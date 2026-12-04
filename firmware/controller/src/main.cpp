#include "runtime.h"

static sfctl::Runtime runtime;

void setup() { runtime.begin(); }

void loop() { runtime.loop(); }
