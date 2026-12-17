# Targets of the faust build for the extraction: the compiler executable only.
# Used with build/backends/regular.cmake (all the regular backends) to write
# compile_commands.json; nothing needs to be built.
set ( INCLUDE_EXECUTABLE  ON  CACHE STRING  "" FORCE )
set ( INCLUDE_STATIC      OFF CACHE STRING  "" FORCE )
set ( INCLUDE_DYNAMIC     OFF CACHE STRING  "" FORCE )
set ( INCLUDE_OSC         OFF CACHE STRING  "" FORCE )
set ( INCLUDE_HTTP        OFF CACHE STRING  "" FORCE )
set ( OSCDYNAMIC          OFF CACHE STRING  "" FORCE )
set ( HTTPDYNAMIC         OFF CACHE STRING  "" FORCE )
set ( INCLUDE_ITP         OFF CACHE STRING  "" FORCE )
set ( ITPDYNAMIC          OFF CACHE STRING  "" FORCE )
set ( INCLUDE_EMCC        OFF CACHE STRING  "" FORCE )
set ( INCLUDE_WASM_GLUE   OFF CACHE STRING  "" FORCE )
