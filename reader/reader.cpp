// The C++ reader of Ariane: the facts of one translation unit, by libclang.
//
// The rules are those of extract/codeindex.py, one for one: the functions with
// their steps and the guards of the steps, the classes, the global variables,
// the typedefs, the enumerations, the macros, and every name that libclang
// resolves to one of them. The docstring of codeindex.py states them; a comment
// here only says what differs. tests/reader.py compares the two on real code.
//
// Two ways to run it. Compiled to WebAssembly, a page calls ariane_read, one unit
// at a time. Compiled for the machine, it reads requests from the files named on
// its command line and writes one line of JSON for each.
//
// A unit says only what the units read before it, by the same program, have not said.
//
// A request is a text, one item per line: the root, the project (a folder of the
// root), the file of the unit, then the arguments of the compiler.

#include <clang-c/Index.h>

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <functional>
#include <iostream>
#include <iterator>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <tuple>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>

#if !defined(__EMSCRIPTEN__)
#include <limits.h>
#endif

using std::string;
using std::string_view;
using std::vector;
using Place = std::pair<unsigned, unsigned>;  // a line and a column

namespace {

// ---- text -------------------------------------------------------------------------------------

string take(CXString s)
{
    const char* c = clang_getCString(s);
    string      r = c ? c : "";
    clang_disposeString(s);
    return r;
}

// The length of the valid UTF-8 character at i, or 0; `bad` is then the number of bytes that one
// U+FFFD stands for (the longest prefix of a character).
size_t utf8_at(string_view s, size_t i, size_t& bad)
{
    auto     b = [&](size_t k) { return k < s.size() ? (unsigned char)s[k] : 0u; };
    unsigned c = b(i), lo = 0x80, hi = 0xBF;
    size_t   n;
    bad = 1;
    if (c < 0x80) return 1;
    if (c >= 0xC2 && c <= 0xDF) {
        n = 2;
    } else if (c >= 0xE0 && c <= 0xEF) {
        n = 3;
        if (c == 0xE0) lo = 0xA0;
        if (c == 0xED) hi = 0x9F;
    } else if (c >= 0xF0 && c <= 0xF4) {
        n = 4;
        if (c == 0xF0) lo = 0x90;
        if (c == 0xF4) hi = 0x8F;
    } else {
        return 0;
    }
    for (size_t k = 1; k < n; k++) {
        unsigned d = b(i + k);
        if (i + k >= s.size() || d < (k == 1 ? lo : 0x80) || d > (k == 1 ? hi : 0xBF)) {
            bad = k;
            return 0;
        }
    }
    return n;
}

void json_string(string& out, string_view s)
{
    static const char* hex = "0123456789abcdef";
    out += '"';
    for (size_t i = 0; i < s.size();) {
        unsigned char c = s[i];
        size_t        bad, n = utf8_at(s, i, bad);
        if (n == 0) {
            out += "\xEF\xBF\xBD";
            i += bad;
        } else if (n > 1) {
            out.append(s.substr(i, n));
            i += n;
        } else {
            if (c == '"' || c == '\\') {
                out += '\\';
                out += char(c);
            } else if (c == '\n') {
                out += "\\n";
            } else if (c < 0x20) {
                out += "\\u00";
                out += hex[c >> 4];
                out += hex[c & 15];
            } else {
                out += char(c);
            }
            i++;
        }
    }
    out += '"';
}

// A JSON object under construction.
struct Object {
    string text;
    void   key(const char* k)
    {
        text += text.empty() ? "{\"" : ",\"";
        text += k;
        text += "\":";
    }
    Object& str(const char* k, string_view v)
    {
        key(k);
        json_string(text, v);
        return *this;
    }
    Object& raw(const char* k, string_view v)
    {
        key(k);
        text += v;
        return *this;
    }
    Object& num(const char* k, long v) { return raw(k, std::to_string(v)); }
    Object& yes(const char* k) { return raw(k, "true"); }
    string  done() const { return text.empty() ? "{}" : text + "}"; }
};

string array(const vector<string>& items)
{
    string r = "[";
    for (size_t i = 0; i < items.size(); i++) (i ? r += "," : r) += items[i];
    return r + "]";
}

string strings(const vector<string>& items)
{
    vector<string> q(items.size());
    for (size_t i = 0; i < items.size(); i++) json_string(q[i], items[i]);
    return array(q);
}

// The length of the white space at i (Unicode's, as Python's str.split has it), or 0.
size_t space_at(string_view s, size_t i)
{
    unsigned char c = s[i];
    if (c == ' ' || (c >= 9 && c <= 13) || (c >= 0x1C && c <= 0x1F)) return 1;
    auto starts = [&](const char* p) { return s.substr(i, strlen(p)) == p; };
    if (starts("\xC2\x85") || starts("\xC2\xA0")) return 2;
    if (starts("\xE1\x9A\x80") || starts("\xE2\x80\xA8") || starts("\xE2\x80\xA9") || starts("\xE2\x80\xAF") ||
        starts("\xE2\x81\x9F") || starts("\xE3\x80\x80"))
        return 3;
    if (starts("\xE2\x80") && i + 2 < s.size() && (unsigned char)s[i + 2] >= 0x80 && (unsigned char)s[i + 2] <= 0x8A)
        return 3;
    return 0;
}

vector<string> words(string_view s)
{
    vector<string> r;
    string         w;
    for (size_t i = 0; i < s.size();) {
        if (size_t n = space_at(s, i)) {
            if (!w.empty()) r.push_back(std::move(w));
            w.clear();
            i += n;
        } else {
            w += s[i++];
        }
    }
    if (!w.empty()) r.push_back(std::move(w));
    return r;
}

bool letter(char c) { return c == '_' || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'); }

// ---- files ------------------------------------------------------------------------------------

string gRoot, gProject;             // real paths
std::set<string> gNamed;            // the files whose names were taken already, from another unit

// What was said already, by table and key. The first unit that shows a declaration says it: a header
// read again with the next unit has nothing new to say. Merging the answers in the order of the
// units gives the index that whole answers would give.
std::unordered_set<string>                    gSaid;
std::unordered_map<string, std::pair<bool, bool>> gRank;  // of a variable: with a comment, a definition
bool said(char table, const string& key) { return !gSaid.insert(table + key).second; }

const string& real_path(const string& p)
{
    static std::unordered_map<string, string> cache;
    auto [it, fresh] = cache.try_emplace(p);
    if (!fresh) return it->second;
#if !defined(__EMSCRIPTEN__)
    char buf[PATH_MAX];
    if (realpath(p.c_str(), buf)) return it->second = buf;
#endif
    // No symbolic link in the files of a page: the path without its `.` and `..`.
    vector<string>     parts;
    std::istringstream in(p);
    for (string s; std::getline(in, s, '/');) {
        if (s == ".." && !parts.empty())
            parts.pop_back();
        else if (!s.empty() && s != "." && s != "..")
            parts.push_back(s);
    }
    string r;
    for (auto& s : parts) r += "/" + s;
    return it->second = r.empty() ? "/" : r;
}

string rel(const string& path)
{
    const string& r = real_path(path);
    if (r.compare(0, gRoot.size() + 1, gRoot + "/") == 0) return r.substr(gRoot.size() + 1);
    return r;
}

const string& source_of(const string& path)
{
    static std::unordered_map<string, string> cache;
    auto [it, fresh] = cache.try_emplace(path);
    if (fresh) {
        std::ifstream in(path, std::ios::binary);
        it->second.assign(std::istreambuf_iterator<char>(in), {});
    }
    return it->second;
}

// The source between two offsets, on one line.
string text(unsigned from, unsigned to, const string& path)
{
    const string& s = source_of(path);
    if (from >= to || from >= s.size()) return "";
    string r;
    for (auto& w : words(string_view(s).substr(from, to - from))) (r.empty() ? r : r += ' ') += w;
    return r;
}

string_view line_of(const string& path, unsigned line)
{
    static std::unordered_map<string, vector<size_t>> cache;
    const string&                                     s = source_of(path);
    auto [it, fresh] = cache.try_emplace(path);
    if (fresh) {
        it->second.push_back(0);
        for (size_t i = 0; i < s.size(); i++)
            if (s[i] == '\n') it->second.push_back(i + 1);
        it->second.push_back(s.size() + 1);
    }
    auto& at = it->second;
    if (line == 0 || line >= at.size()) return {};
    return string_view(s).substr(at[line - 1], at[line] - at[line - 1] - 1);
}

// ---- cursors ----------------------------------------------------------------------------------

struct Loc {
    CXFile   file = nullptr;
    unsigned line = 0, col = 0, offset = 0;
};

// The names of files live as long as the unit: one unit at a time in this cache.
std::unordered_map<CXFile, string> gNames, gReals;
const string&                      name_of(CXFile f)
{
    auto [it, fresh] = gNames.try_emplace(f);
    if (fresh) it->second = take(clang_getFileName(f));
    return it->second;
}
const string& real_of(CXFile f)
{
    auto [it, fresh] = gReals.try_emplace(f);
    if (fresh) it->second = real_path(name_of(f));
    return it->second;
}

Loc expansion(CXSourceLocation l)
{
    Loc r;
    clang_getExpansionLocation(l, &r.file, &r.line, &r.col, &r.offset);
    return r;
}
Loc    loc(CXCursor c) { return expansion(clang_getCursorLocation(c)); }
Loc    start(CXCursor c) { return expansion(clang_getRangeStart(clang_getCursorExtent(c))); }
Loc    end(CXCursor c) { return expansion(clang_getRangeEnd(clang_getCursorExtent(c))); }
string spelling(CXCursor c) { return take(clang_getCursorSpelling(c)); }
string usr(CXCursor c) { return take(clang_getCursorUSR(c)); }
bool   null(CXCursor c) { return clang_Cursor_isNull(c); }
bool   same(CXCursor a, CXCursor b) { return clang_equalCursors(a, b); }

CXCursor definition_or(CXCursor c)
{
    CXCursor d = clang_getCursorDefinition(c);
    return null(d) ? c : d;
}

vector<CXCursor> children(CXCursor c)
{
    vector<CXCursor> r;
    clang_visitChildren(
        c,
        [](CXCursor k, CXCursor, CXClientData d) {
            static_cast<vector<CXCursor>*>(d)->push_back(k);
            return CXChildVisit_Continue;
        },
        &r);
    return r;
}

CXCursor first_child(CXCursor c)
{
    CXCursor r = clang_getNullCursor();
    clang_visitChildren(
        c,
        [](CXCursor k, CXCursor, CXClientData d) {
            *static_cast<CXCursor*>(d) = k;
            return CXChildVisit_Break;
        },
        &r);
    return r;
}

bool is_function(CXCursorKind k)
{
    return k == CXCursor_FunctionDecl || k == CXCursor_CXXMethod || k == CXCursor_Constructor ||
           k == CXCursor_Destructor || k == CXCursor_ConversionFunction || k == CXCursor_FunctionTemplate;
}
bool is_local_class(CXCursorKind k)
{
    return k == CXCursor_ClassDecl || k == CXCursor_StructDecl || k == CXCursor_ClassTemplate || k == CXCursor_UnionDecl;
}
bool is_class(CXCursorKind k) { return is_local_class(k) || k == CXCursor_ClassTemplatePartialSpecialization; }
bool is_container(CXCursorKind k)
{
    return is_class(k) || k == CXCursor_Namespace || k == CXCursor_LinkageSpec || k == CXCursor_UnexposedDecl;
}
bool is_typedef(CXCursorKind k)
{
    return k == CXCursor_TypedefDecl || k == CXCursor_TypeAliasDecl || k == CXCursor_TypeAliasTemplateDecl;
}
bool is_scope(CXCursorKind k)
{
    return k == CXCursor_Namespace || k == CXCursor_TranslationUnit || k == CXCursor_LinkageSpec ||
           k == CXCursor_UnexposedDecl;
}
bool is_reference(CXCursorKind k)
{
    return k == CXCursor_DeclRefExpr || k == CXCursor_MemberRefExpr || k == CXCursor_TypeRef ||
           k == CXCursor_TemplateRef || k == CXCursor_MemberRef || k == CXCursor_VariableRef ||
           k == CXCursor_OverloadedDeclRef || k == CXCursor_MacroExpansion || k == CXCursor_CallExpr;
}
bool is_declaration(CXCursorKind k)
{
    return is_function(k) || is_class(k) || is_typedef(k) || k == CXCursor_VarDecl || k == CXCursor_ParmDecl ||
           k == CXCursor_FieldDecl || k == CXCursor_EnumDecl || k == CXCursor_EnumConstantDecl ||
           k == CXCursor_MacroDefinition || k == CXCursor_UnexposedDecl;
}

const char* kind_name(CXCursorKind k)
{
    switch (k) {
        case CXCursor_FunctionDecl: return "function_decl";
        case CXCursor_CXXMethod: return "cxx_method";
        case CXCursor_Constructor: return "constructor";
        case CXCursor_Destructor: return "destructor";
        case CXCursor_ConversionFunction: return "conversion_function";
        case CXCursor_FunctionTemplate: return "function_template";
        case CXCursor_ClassDecl: return "class_decl";
        case CXCursor_StructDecl: return "struct_decl";
        case CXCursor_ClassTemplate: return "class_template";
        case CXCursor_ClassTemplatePartialSpecialization: return "class_template_partial_specialization";
        case CXCursor_UnionDecl: return "union_decl";
        default: return "";
    }
}

bool in_project(CXCursor c)
{
    CXFile f = loc(c).file;
    return f && real_of(f).compare(0, gProject.size(), gProject) == 0;
}

string qualified(CXCursor c)
{
    string r = spelling(c);
    for (CXCursor p = clang_getCursorSemanticParent(c); !null(p) && p.kind != CXCursor_TranslationUnit;
         p          = clang_getCursorSemanticParent(p)) {
        string s = spelling(p);
        if (!s.empty()) r = s + "::" + r;
    }
    return r;
}

// libclang keeps, for all the declarations of a thing, the first comment it is asked for. What was said
// already is skipped, but its comment is asked for all the same: the answers of this unit must not
// depend on the units read before.
void ask_comment(CXCursor c) { clang_disposeString(clang_Cursor_getRawCommentText(c)); }

// The comment of a declaration, and where it begins, written to `o`; false without a comment.
bool comment(CXCursor c, Object& o)
{
    string raw = take(clang_Cursor_getRawCommentText(c));
    if (raw.empty()) return false;
    o.str("comment", raw);
    Loc s = expansion(clang_getRangeStart(clang_Cursor_getCommentRange(c)));
    if (s.file) {
        string at = "[";
        json_string(at, rel(name_of(s.file)));
        o.raw("comment_at", at + "," + std::to_string(s.line) + "]");
    }
    return true;
}

// ---- the steps of a function ------------------------------------------------------------------

// The guard that `s` puts on its child number i, or nothing.
string guard(CXCursor s, size_t i, const vector<CXCursor>& kids, const string& path)
{
    unsigned s0   = start(s).offset;
    size_t   last = kids.size() - 1;
    switch (s.kind) {
        case CXCursor_IfStmt: {
            // Children: [init], [condition variable], condition, then, [else].
            bool has_else = false;
            if (kids.size() >= 3)
                for (auto& w : words(text(end(kids[last - 1]).offset, start(kids[last]).offset, path)))
                    has_else |= w == "else";
            size_t then_i = has_else ? last - 1 : last;
            string head   = text(s0, start(kids[then_i]).offset, path);
            if (i == then_i) return head;
            if (has_else && i == last) return "else de " + head;
            return "";
        }
        case CXCursor_ForStmt:
        case CXCursor_WhileStmt:
        case CXCursor_CXXForRangeStmt:
        case CXCursor_SwitchStmt:
        case CXCursor_CaseStmt:
        case CXCursor_CXXCatchStmt:
            return i == last ? text(s0, start(kids[last]).offset, path) : "";
        case CXCursor_DoStmt:
            if (i == 0 && kids.size() > 1)
                return "do … while (" + text(start(kids[1]).offset, end(kids[1]).offset, path) + ")";
            return "";
        case CXCursor_DefaultStmt:
            return "default:";
        case CXCursor_ConditionalOperator: {
            if (kids.size() != 3 || i == 0) return "";
            string cond = text(start(kids[0]).offset, end(kids[0]).offset, path);
            return i == 1 ? cond + " ?" : "non (" + cond + ") :";
        }
        case CXCursor_LambdaExpr:
            return "dans une lambda";
        default:
            return "";
    }
}

// The string of startTiming("...") or endTiming("..."); false when there is none.
bool string_literal(CXCursor c, string& out)
{
    if (c.kind == CXCursor_StringLiteral) {
        out = spelling(c);
        if (out.size() >= 2 && out.front() == '"' && out.back() == '"') out = out.substr(1, out.size() - 2);
        return true;
    }
    for (CXCursor k : children(c))
        if (string_literal(k, out)) return true;
    return false;
}

CXCursor through(CXCursor c, bool parentheses)
{
    while (!null(c) && (c.kind == CXCursor_UnexposedExpr || (parentheses && c.kind == CXCursor_ParenExpr)))
        c = first_child(c);
    return c;
}

// The reference that a node assigns, as its place; false when it assigns none.
bool written_by(CXCursor n, const string& path, Place& at)
{
    if (n.kind != CXCursor_CompoundAssignOperator && n.kind != CXCursor_BinaryOperator && n.kind != CXCursor_UnaryOperator)
        return false;
    auto kids = children(n);
    auto here = [&](const Loc& l) { return l.file && name_of(l.file) == path; };
    if (n.kind == CXCursor_CompoundAssignOperator) {
        if (kids.empty()) return false;
    } else if (n.kind == CXCursor_BinaryOperator) {
        if (kids.size() != 2) return false;
        Loc a = end(kids[0]), b = start(kids[1]);
        if (!here(a) || !here(b) || text(a.offset, b.offset, path) != "=") return false;
    } else {
        if (kids.size() != 1) return false;
        Loc s = start(n);
        if (!here(s)) return false;
        string op = text(s.offset, start(kids[0]).offset, path) + text(end(kids[0]).offset, end(n).offset, path);
        if (op != "++" && op != "--") return false;
    }
    CXCursor t = through(kids[0], true);
    if (!null(t) && (t.kind == CXCursor_ArraySubscriptExpr || (t.kind == CXCursor_CallExpr && spelling(t) == "operator[]")))
        t = through(first_child(t), true);
    if (null(t) || (t.kind != CXCursor_MemberRefExpr && t.kind != CXCursor_DeclRefExpr)) return false;
    Loc l = loc(t);
    at    = {l.line, l.col};
    return true;
}

struct Steps {
    const string&                         path;
    vector<CXCursor>&                     local_classes;
    std::set<Place>&                      written;
    std::set<Place>                       callees;  // the names of the calls: references that are calls
    vector<std::pair<Place, string>>      steps;

    static string guards_text(const vector<string>& g) { return strings(g); }

    // The expression that names the function of a call: its place, and whether the call is on the object itself.
    bool callee(CXCursor call, Place& at, bool& self)
    {
        CXCursor target = clang_getCursorReferenced(call);
        if (null(target)) return false;
        for (CXCursor c : children(call)) {
            c = through(c, false);
            if (null(c) || (c.kind != CXCursor_DeclRefExpr && c.kind != CXCursor_MemberRefExpr)) continue;
            CXCursor r = clang_getCursorReferenced(c);
            if (null(r) || !same(r, target)) continue;
            Loc l = loc(c);
            at    = {l.line, l.col};
            callees.insert(at);
            if (c.kind == CXCursor_MemberRefExpr) {
                CXCursor base = through(first_child(c), false);
                self          = null(base) || base.kind == CXCursor_CXXThisExpr;
            }
            return true;
        }
        return false;
    }

    void walk(CXCursor node, vector<string>& guards)
    {
        auto kids = children(node);
        for (size_t i = 0; i < kids.size(); i++) {
            CXCursor c = kids[i];
            if (is_local_class(c.kind)) {
                local_classes.push_back(c);
                continue;
            }
            string g = guard(node, i, kids, path);
            if (!g.empty()) guards.push_back(g);
            Place w;
            if (written_by(c, path, w)) written.insert(w);
            Loc   l    = loc(c);
            Place here = {l.line, l.col}, at;
            bool  self = false, named = c.kind == CXCursor_CallExpr && callee(c, at, self);
            if (c.kind == CXCursor_DeclRefExpr && !callees.count(here)) {
                CXCursor r = clang_getCursorReferenced(c);
                if (!null(r) && is_function(r.kind)) {
                    // A function passed as a value: called later, through a pointer.
                    Object o;
                    o.str("name", spelling(c)).num("line", l.line).num("col", l.col).str("target", usr(r)).yes("reference");
                    if (!guards.empty()) o.raw("guards", strings(guards));
                    steps.push_back({here, o.done()});
                }
            }
            string name = c.kind == CXCursor_CallExpr ? spelling(c) : "";
            if (!name.empty()) {
                CXCursor r = clang_getCursorReferenced(c);
                bool     f = !null(r) && is_function(r.kind);
                Object   o;
                o.str("name", name).num("line", l.line).num("col", l.col);
                if (f)
                    o.str("target", usr(r));
                else
                    o.raw("target", "null");
                if (named && at != here)
                    o.raw("at", "[" + std::to_string(at.first) + "," + std::to_string(at.second) + "]");
                if (self) o.yes("self");
                if (!guards.empty()) o.raw("guards", strings(guards));
                if (f && r.kind == CXCursor_CXXMethod && clang_CXXMethod_isVirtual(r)) o.yes("virtual");
                string m;
                if ((name == "startTiming" || name == "endTiming") && string_literal(c, m))
                    o.str(name == "startTiming" ? "marker" : "marker_end", m);
                steps.push_back({here, o.done()});
            }
            walk(c, guards);
            if (!g.empty()) guards.pop_back();
        }
    }
};

// ---- the declarations -------------------------------------------------------------------------

// The class of the project a type is or points to, as its USR, or nothing.
string type_class(CXType t)
{
    t = clang_getCanonicalType(t);
    while (t.kind == CXType_Pointer || t.kind == CXType_LValueReference || t.kind == CXType_RValueReference)
        t = clang_getCanonicalType(clang_getPointeeType(t));
    CXCursor d = clang_getTypeDeclaration(t);
    if (null(d) || !is_class(d.kind) || !in_project(d)) return "";
    return usr(definition_or(d));
}

struct Table {
    vector<string>                          keys;
    std::unordered_map<string, string>      records;
    bool has(const string& k) const { return records.count(k) != 0; }
    void put(const string& k, string v)
    {
        auto [it, fresh] = records.insert_or_assign(k, std::move(v));
        if (fresh) keys.push_back(k);
    }
    string done() const
    {
        string r = "{";
        for (auto& k : keys) {
            if (r.size() > 1) r += ",";
            json_string(r, k);
            r += ":";
            r += records.at(k);
        }
        return r + "}";
    }
};

struct Unit {
    Table                                   functions, decl_comments, classes, variables, typedefs, enums, macros;
    std::unordered_map<string, std::set<Place>> written;  // by real path

    static Object placed(CXCursor c, bool macro = false)
    {
        Object o;
        string s = spelling(c);
        o.str("name", s).str("qname", macro ? s : qualified(c)).str("file", rel(name_of(loc(c).file)));
        o.num("line", start(c).line).num("end", end(c).line);
        return o;
    }

    string function(CXCursor c, vector<CXCursor>& local_classes)
    {
        string path = name_of(loc(c).file);
        Object o    = placed(c);
        o.str("usr", usr(c)).str("kind", kind_name(c.kind));
        vector<string> steps;
        for (CXCursor b : children(c)) {
            if (b.kind != CXCursor_CompoundStmt) continue;
            Steps          s{path, local_classes, written[real_path(path)], {}, {}};
            vector<string> guards;
            s.walk(b, guards);
            std::stable_sort(s.steps.begin(), s.steps.end(), [](auto& a, auto& b) { return a.first < b.first; });
            for (auto& x : s.steps) steps.push_back(std::move(x.second));
            break;
        }
        o.raw("steps", array(steps));
        comment(c, o);
        if (c.kind == CXCursor_CXXMethod) {
            if (clang_CXXMethod_isVirtual(c)) o.yes("virtual");
            CXCursor*      over  = nullptr;
            unsigned       count = 0;
            vector<string> usrs;
            clang_getOverriddenCursors(c, &over, &count);
            for (unsigned i = 0; i < count; i++) usrs.push_back(usr(over[i]));
            if (over) clang_disposeOverriddenCursors(over);
            if (count) o.raw("overrides", strings(usrs));
        }
        CXCursor p = clang_getCursorSemanticParent(c);
        if (!null(p) && is_class(p.kind)) o.str("class", usr(p));
        return o.done();
    }

    void add_class(CXCursor c)
    {
        if (!clang_isCursorDefinition(c)) return;
        string u = usr(c);
        if (said('c', u)) return ask_comment(c);
        vector<string> bases, fields, methods;
        for (CXCursor f : children(c)) {
            Object o;
            if (f.kind == CXCursor_CXXBaseSpecifier) {
                CXCursor r = clang_getCursorReferenced(f);
                if (!null(r)) bases.push_back(usr(definition_or(r)));
            } else if (is_function(f.kind)) {
                methods.push_back(o.str("usr", usr(f)).str("name", spelling(f)).num("line", loc(f).line).done());
            } else if (f.kind == CXCursor_FieldDecl || f.kind == CXCursor_VarDecl) {
                CXType t = clang_getCursorType(f);
                Loc    l = loc(f);
                o.str("usr", usr(f)).str("name", spelling(f)).str("type", take(clang_getTypeSpelling(t)));
                o.num("line", l.line).num("col", l.col);
                if (f.kind == CXCursor_VarDecl) o.yes("static");
                string k = type_class(t);
                if (!k.empty()) o.str("class", k);
                fields.push_back(o.done());
            }
        }
        Object o;
        o.str("qname", qualified(c)).raw("bases", strings(bases)).str("kind", kind_name(c.kind));
        o.str("file", rel(name_of(loc(c).file))).num("line", start(c).line).num("end", end(c).line);
        o.raw("fields", array(fields)).raw("methods", array(methods));
        comment(c, o);
        classes.put(u, o.done());
    }

    void add_variable(CXCursor c)
    {
        string u = usr(c);
        Object o = placed(c);
        CXType t = clang_getCursorType(c);
        o.str("type", take(clang_getTypeSpelling(t)));
        bool def = clang_isCursorDefinition(c);
        if (def) o.yes("definition");
        string k = type_class(t);
        if (!k.empty()) o.str("class", k);
        std::pair<bool, bool> rank = {comment(c, o), def};
        auto [it, fresh]           = gRank.try_emplace(u, rank);
        if (!fresh && rank <= it->second) return;
        it->second = rank;
        variables.put(u, o.done());
    }

    void add_declaration(CXCursor c, Table& table)
    {
        string u = usr(c);
        if (said('d', u)) return c.kind == CXCursor_MacroDefinition ? void() : ask_comment(c);
        bool   macro = c.kind == CXCursor_MacroDefinition;
        Object o     = placed(c, macro);
        if (!macro) comment(c, o);
        if (c.kind == CXCursor_EnumDecl) {
            vector<string> ks;
            for (CXCursor k : children(c)) {
                Object e;
                if (k.kind == CXCursor_EnumConstantDecl)
                    ks.push_back(e.str("usr", usr(k)).str("name", spelling(k)).num("line", loc(k).line).done());
            }
            o.raw("constants", array(ks));
        }
        table.put(u, o.done());
    }

    void visit(CXCursor at)
    {
        for (CXCursor c : children(at)) {
            if (!in_project(c)) continue;
            if (is_class(c.kind))
                add_class(c);
            else if (is_typedef(c.kind))
                add_declaration(c, typedefs);
            else if (c.kind == CXCursor_EnumDecl && clang_isCursorDefinition(c))
                add_declaration(c, enums);
            else if (c.kind == CXCursor_MacroDefinition)
                add_declaration(c, macros);
            else if (c.kind == CXCursor_VarDecl) {
                CXCursor p = clang_getCursorSemanticParent(c);
                if (!null(p) && is_scope(p.kind)) add_variable(c);  // not a static field, defined out of its class
            }
            if (is_function(c.kind)) {
                string u = usr(c);
                if (clang_isCursorDefinition(c)) {
                    // Said already, but its file has its names to give: what the body assigns is needed.
                    if (functions.has(u)) continue;
                    bool again = said('f', u);
                    if (again && gNamed.count(real_of(loc(c).file))) {
                        ask_comment(c);
                        continue;
                    }
                    vector<CXCursor> local;
                    string           f = function(c, local);
                    if (!again) functions.put(u, std::move(f));
                    for (CXCursor k : local) {
                        add_class(k);
                        visit(k);
                    }
                } else {
                    Object o;
                    if (comment(c, o) && !said('m', u)) decl_comments.put(u, o.done());
                }
            } else if (is_container(c.kind)) {
                visit(c);
            }
        }
    }
};

// ---- the names --------------------------------------------------------------------------------

// The template that an implicit instance comes from, when it stands where the instance does.
CXCursor template_of(CXCursor r)
{
    CXCursor t = clang_getSpecializedCursorTemplate(r);
    if (null(t) || clang_isInvalid(t.kind)) return r;
    Loc a = loc(r);
    if (!a.file) return r;
    for (CXCursor c : {t, clang_getCursorDefinition(t)}) {
        if (null(c)) continue;
        Loc b = loc(c);
        if (b.file && a.line == b.line && a.col == b.col && name_of(a.file) == name_of(b.file)) return t;
    }
    return r;
}

// A field of an instance of a class template: the one of the template.
CXCursor template_member(CXCursor r)
{
    CXCursor p = clang_getCursorSemanticParent(r);
    if (null(p) || !is_class(p.kind)) return r;
    CXCursor t = template_of(p);
    if (same(t, p)) return r;
    string s = spelling(r);
    for (CXCursor c : children(t))
        if (c.kind == r.kind && spelling(c) == s) return c;
    return r;
}

bool in_body(CXCursor c)
{
    if (null(c)) return false;
    CXCursor p = clang_getCursorSemanticParent(c);
    return !null(p) && is_function(p.kind);
}

struct Entity {
    char   kind = 0;  // f c t e k v m x l, as in codeindex.py; 0: none
    string key;
    int    line = 0;  // of a local
};

Entity entity(CXCursor r, const string& real)
{
    auto k     = r.kind;
    auto local = [&]() -> Entity {
        Loc l = loc(r);
        if (l.file && real_of(l.file) == real) return {'l', "", int(l.line)};
        return {};
    };
    if (is_function(k)) return {'f', usr(r)};
    if (is_class(k)) return {'c', usr(definition_or(r))};
    if (k == CXCursor_EnumDecl) return in_body(r) ? local() : Entity{'e', usr(definition_or(r))};
    if (k == CXCursor_EnumConstantDecl) return in_body(clang_getCursorSemanticParent(r)) ? local() : Entity{'k', usr(r)};
    if (is_typedef(k)) return in_body(r) ? local() : Entity{'t', usr(r)};
    if (k == CXCursor_FieldDecl) return {'m', usr(r)};
    if (k == CXCursor_VarDecl) {
        CXCursor p = clang_getCursorSemanticParent(r);
        if (!null(p) && is_class(p.kind)) return {'m', usr(r)};
        if (!null(p) && is_scope(p.kind)) return {'v', usr(r)};
        return local();
    }
    if (k == CXCursor_ParmDecl || (k == CXCursor_UnexposedDecl && in_body(r))) return local();
    if (k == CXCursor_MacroDefinition) return {'x', usr(r)};
    return {};
}

struct Name {
    Entity e;
    bool   written = false;
};
using Names = std::map<Place, Name>;

// The identifier written at a column (from 1; after the ~ of a destructor, `col` moves) is `name`.
bool written_there(string_view line, unsigned& col, string_view name, bool tilde)
{
    if (tilde && col >= 1 && col - 1 < line.size() && line[col - 1] == '~') col++;
    size_t i = col - 1, j = i;
    if (i >= line.size() || !letter(line[i])) return false;
    while (j < line.size() && (letter(line[j]) || (line[j] >= '0' && line[j] <= '9'))) j++;
    while (!name.empty() && name[0] == '~') name.remove_prefix(1);
    return line.substr(i, j - i) == name;
}

void names_under(CXCursor d, std::map<string, Names>& out, const Unit& unit)
{
    Loc    l = loc(d);
    Names* names = nullptr;
    if (l.file && (is_reference(d.kind) || is_declaration(d.kind))) {
        auto it = out.find(real_of(l.file));
        if (it != out.end()) names = &it->second;
    }
    if (names) {
        const string& path = real_of(l.file);
        CXCursor      r    = is_reference(d.kind) ? clang_getCursorReferenced(d) : d;
        [&] {
            if (null(r) || clang_isInvalid(r.kind) || !in_project(r)) return;
            if (d.kind == CXCursor_CallExpr && r.kind == CXCursor_Constructor) {
                r = clang_getCursorSemanticParent(r);  // Foo(x): the class; the call is a step
                if (null(r)) return;
            }
            if (is_class(r.kind) || is_function(r.kind))
                r = template_of(r);
            else if (r.kind == CXCursor_FieldDecl || r.kind == CXCursor_VarDecl)
                r = template_member(r);
            string   name = spelling(r);
            unsigned line = l.line, col = l.col;
            if (!written_there(line_of(path, line), col, name, true)) {
                // A name given to a macro: written after the macro, in the same file.
                Loc s;
                clang_getSpellingLocation(clang_getCursorLocation(d), &s.file, &s.line, &s.col, &s.offset);
                if (!s.file || real_of(s.file) != path || s.offset <= l.offset) return;
                line = s.line;
                col  = s.col;
                if (!written_there(line_of(path, line), col, name, false)) return;
            }
            Entity e = entity(r, path);
            if (!e.kind) return;
            auto w = unit.written.find(path);
            (*names)[{line, col}] = {e, w != unit.written.end() && w->second.count({line, col}) != 0};
        }();
    }
    for (CXCursor c : children(d)) names_under(c, out, unit);
}

void names_of_macros(CXTranslationUnit tu, const vector<CXCursor>& tops, std::map<string, Names>& out)
{
    std::unordered_map<string, CXCursor> macros;  // by name, the last definition
    for (CXCursor t : tops)
        if (t.kind == CXCursor_MacroDefinition) macros[spelling(t)] = t;
    for (CXCursor t : tops) {
        if (t.kind != CXCursor_MacroDefinition) continue;
        Loc l = loc(t);
        if (!l.file) continue;
        auto it = out.find(real_of(l.file));
        if (it == out.end()) continue;
        CXToken* toks = nullptr;
        unsigned n    = 0;
        clang_tokenize(tu, clang_getCursorExtent(t), &toks, &n);
        auto name = [&](unsigned i) { return take(clang_getTokenSpelling(tu, toks[i])); };
        auto edge = [&](unsigned i, bool first) {
            CXSourceRange x = clang_getTokenExtent(tu, toks[i]);
            return expansion(first ? clang_getRangeStart(x) : clang_getRangeEnd(x)).offset;
        };
        std::unordered_set<string> params;
        unsigned                   i = 1;
        if (n > 1 && name(1) == "(" && edge(1, true) == edge(0, false)) {
            for (i = 2; i < n && name(i) != ")"; i++) params.insert(name(i));
            i++;
        }
        for (; i < n; i++) {
            if (clang_getTokenKind(toks[i]) != CXToken_Identifier) continue;
            string s = name(i);
            auto   m = macros.find(s);
            if (params.count(s) || m == macros.end() || !in_project(m->second)) continue;
            Loc at = expansion(clang_getTokenLocation(tu, toks[i]));
            it->second.try_emplace({at.line, at.col}, Name{{'x', usr(m->second)}, false});
        }
        if (toks) clang_disposeTokens(tu, toks, n);
    }
}

// The names of the file of the unit and of the files of the project it includes, those not taken
// from another unit already.
string names(CXTranslationUnit tu, const string& path, const Unit& unit, vector<string>& reads)
{
    std::set<string> files = {real_path(path)};
    clang_getInclusions(
        tu,
        [](CXFile f, CXSourceLocation*, unsigned depth, CXClientData d) {
            if (depth > 0) static_cast<std::set<string>*>(d)->insert(real_of(f));
        },
        &files);
    std::map<string, Names> out;
    for (auto& f : files)
        if (f.compare(0, gProject.size(), gProject) == 0) {
            reads.push_back(rel(f));
            if (gNamed.insert(f).second) out[f];
        }
    auto tops = children(clang_getTranslationUnitCursor(tu));
    for (CXCursor t : tops) {
        CXFile f = loc(t).file;
        if (f && out.count(real_of(f))) names_under(t, out, unit);
    }
    names_of_macros(tu, tops, out);
    string r = "{";
    for (auto& [file, names] : out) {
        if (r.size() > 1) r += ",";
        json_string(r, rel(file));
        r += ":[";
        bool first = true;
        for (auto& [at, n] : names) {
            if (!first) r += ",";
            first = false;
            r += "[" + std::to_string(at.first) + "," + std::to_string(at.second) + ",\"" + n.e.kind + "\",";
            if (n.e.kind == 'l')
                r += std::to_string(n.e.line);
            else
                json_string(r, n.e.key);
            r += n.written ? ",1]" : "]";
        }
        r += "]";
    }
    return r + "}";
}

// A request, line by line.
vector<string> lines_of(const string& request)
{
    vector<string>     lines;
    std::istringstream in(request);
    for (string l; std::getline(in, l);) lines.push_back(l);
    return lines;
}

// Have clang read the file of a request, with its arguments. Null when it could not.
CXTranslationUnit parse(CXIndex index, const vector<string>& lines, unsigned options)
{
    vector<const char*> args;
    for (size_t i = 3; i < lines.size(); i++) args.push_back(lines[i].c_str());
    return clang_parseTranslationUnit(index, lines[2].c_str(), args.data(), int(args.size()), nullptr, 0, options);
}

// The number of errors, and the first of them: a header that is missing, most often.
long errors_of(CXTranslationUnit tu, string& first)
{
    long errors = 0;
    for (unsigned i = 0, n = clang_getNumDiagnostics(tu); i < n; i++) {
        CXDiagnostic d = clang_getDiagnostic(tu, i);
        if (clang_getDiagnosticSeverity(d) >= CXDiagnostic_Error && errors++ == 0)
            first = take(clang_formatDiagnostic(d, clang_defaultDiagnosticDisplayOptions()));
        clang_disposeDiagnostic(d);
    }
    return errors;
}

string read_unit(const string& request)
{
    vector<string> lines = lines_of(request);
    if (lines.size() < 3) return "{\"errors\":\"a request has a root, a project and a file\"}";
    gRoot               = real_path(lines[0]);
    gProject            = real_path(gRoot + "/" + lines[1]);
    const string file   = lines[2];

    gNames.clear();
    gReals.clear();
    CXIndex           index = clang_createIndex(0, 0);
    CXTranslationUnit tu    = parse(index, lines, CXTranslationUnit_DetailedPreprocessingRecord);
    string            first;
    long              errors = tu ? errors_of(tu, first) : 1;
    // The precompiled headers show the unit more than it asks for: a name of the library that it does not
    // expect can be an error. What counts is the unit as it is written: it is read again without them.
    auto pch = std::find(lines.begin(), lines.end(), "-include-pch");
    if (errors && pch != lines.end()) {
        lines.erase(pch, pch + 2);
        if (tu) clang_disposeTranslationUnit(tu);
        tu     = parse(index, lines, CXTranslationUnit_DetailedPreprocessingRecord);
        errors = tu ? errors_of(tu, first) : 1;
    }
    Object            o;
    o.str("file", rel(file));
    if (!tu) {
        clang_disposeIndex(index);
        return o.str("errors", "the unit could not be read").done();
    }
    Unit           u;
    vector<string> reads;
    u.visit(clang_getTranslationUnitCursor(tu));
    o.raw("functions", u.functions.done()).raw("decl_comments", u.decl_comments.done()).raw("classes", u.classes.done());
    o.raw("variables", u.variables.done()).raw("typedefs", u.typedefs.done()).raw("enums", u.enums.done());
    o.raw("macros", u.macros.done()).raw("names", names(tu, file, u, reads));
    o.raw("reads", strings(reads));  // the files of the project it was read from: it is stale when one of them changes
    o.num("errors", errors);
    if (errors) o.str("first_error", first);
    clang_disposeTranslationUnit(tu);
    clang_disposeIndex(index);
    return o.done();
}

}  // namespace

#if defined(__EMSCRIPTEN__)
#include <dlfcn.h>
// libclang looks for its own headers next to itself, and stops when it does not know where it is. In
// WebAssembly it is nowhere: this answers for it, with the place it has on the machine of the judge. The
// page gives its own (-resource-dir).
extern "C" int dladdr(const void*, Dl_info* info)
{
    *info           = {};
    info->dli_fname = "/usr/lib/llvm-18/lib/libclang.so";
    return 1;
}
#endif

extern "C" {

// Read one unit. The text returned is JSON; it lives until the next call.
const char* ariane_read(const char* request)
{
    static string answer;
    answer = read_unit(request);
    return answer.c_str();
}

// Read the headers that a file includes, once, and keep them as clang has them in memory (a precompiled
// header) in the file `out`: a unit that takes it (-include-pch) does not read them again. The same
// request as for a unit. Returns the number of errors, or -1 when nothing was written.
int ariane_precompile(const char* request, const char* out)
{
    vector<string> lines = lines_of(request);
    if (lines.size() < 3) return -1;
    CXIndex           index  = clang_createIndex(0, 0);
    CXTranslationUnit tu     = parse(index, lines, CXTranslationUnit_Incomplete | CXTranslationUnit_ForSerialization);
    int               errors = -1;
    if (tu) {
        string first;
        errors = int(errors_of(tu, first));
        if (clang_saveTranslationUnit(tu, out, clang_defaultSaveOptions(tu)) != CXSaveError_None) errors = -1;
        clang_disposeTranslationUnit(tu);
    }
    clang_disposeIndex(index);
    return errors;
}

// Forget what was said: the next unit says everything it shows.
void ariane_forget()
{
    gNamed.clear();
    gSaid.clear();
    gRank.clear();
}
}

#if !defined(__EMSCRIPTEN__)
int main(int argc, char** argv)
{
    if (argc == 4 && string(argv[1]) == "--precompile") {
        std::ifstream      in(argv[2], std::ios::binary);
        std::ostringstream s;
        s << in.rdbuf();
        return ariane_precompile(s.str().c_str(), argv[3]) != 0;
    }
    bool each = argc > 1 && string(argv[1]) == "--each";  // each unit as if it were the first
    for (int i = each ? 2 : 1; i < argc; i++) {
        std::ifstream      in(argv[i], std::ios::binary);
        std::ostringstream s;
        s << in.rdbuf();
        if (each) ariane_forget();
        std::cout << ariane_read(s.str().c_str()) << "\n";
    }
}
#endif
