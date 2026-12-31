#pragma once
enum Reason { Frozen=1, Range=2, WarmArrival=4, Expired=8, Doubt=16, Gap=32, Integrity=64, Fault=128, Unverified=256 };
// Temperatures in hundredths of a degree. A nonzero mask always blocks opening.
extern "C" int judge(int previous, int temperature, int elapsed, int remaining, int arrival, int flags);
