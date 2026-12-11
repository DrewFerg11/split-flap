# PlatformIO pre-script for the PY32 builds (node_py32, node-v03, boot-v03): the Arm CMSIS core headers
# (core_cm0plus.h) from PlatformIO's framework-cmsis package, newlib-nano with no OS stubs, and py32/ on the
# linker search path so the linker scripts can INCLUDE py32f003x8_sections.ld.
import os

Import("env")

env.Append(
    CPPPATH=[env.PioPlatform().get_package_dir("framework-cmsis") + "/CMSIS/Core/Include"],
    LIBPATH=[os.path.join(env.subst("$PROJECT_DIR"), "py32")],
    LINKFLAGS=["--specs=nano.specs", "--specs=nosys.specs"],
)
