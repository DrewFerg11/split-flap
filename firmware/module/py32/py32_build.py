# PlatformIO pre-script for the node_py32 build: the Arm CMSIS core headers (core_cm0plus.h) from PlatformIO's
# framework-cmsis package, and newlib-nano with no OS stubs.
Import("env")

env.Append(
    CPPPATH=[env.PioPlatform().get_package_dir("framework-cmsis") + "/CMSIS/Core/Include"],
    LINKFLAGS=["--specs=nano.specs", "--specs=nosys.specs"],
)
