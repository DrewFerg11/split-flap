#pragma once

#define SFCTL_LITERAL_(value) #value
#define SFCTL_LITERAL(value) SFCTL_LITERAL_(value)

#ifdef SFCTL_RELEASE_VERSION
#define SFCTL_VERSION SFCTL_LITERAL(SFCTL_RELEASE_VERSION)
#elif defined(SFCTL_DEV_REV)
#define SFCTL_VERSION "dev-" SFCTL_LITERAL(SFCTL_DEV_REV)
#else
#define SFCTL_VERSION "dev-unknown"
#endif

#ifndef SFCTL_PROJECT_TOKEN
#define SFCTL_PROJECT_TOKEN controller
#endif

#ifndef SFCTL_BOARD_TOKEN
#define SFCTL_BOARD_TOKEN unknown
#endif

// The controller release the controller code in this build comes from (ota_build.py): "0.1.0-rc.5", with "+"
// when it is newer than that tag. An app build reports it next to its own version.
#ifdef SFCTL_CONTROLLER_BASE_TOKEN
#define SFCTL_CONTROLLER_BASE SFCTL_LITERAL(SFCTL_CONTROLLER_BASE_TOKEN)
#else
#define SFCTL_CONTROLLER_BASE "unknown"
#endif

#define SFCTL_PROJECT SFCTL_LITERAL(SFCTL_PROJECT_TOKEN)
#define SFCTL_BOARD SFCTL_LITERAL(SFCTL_BOARD_TOKEN)
#define SFCTL_IDENTITY SFCTL_PROJECT "/" SFCTL_BOARD
