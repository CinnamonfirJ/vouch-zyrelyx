#include "rules.h"
extern "C" int may_open(int mask, int inspection) {
  return inspection ? mask == WarmArrival : mask == 0;
}
extern "C" int judge(int previous, int temperature, int elapsed, int remaining, int arrival, int flags) {
  int result = previous | flags;
  if (elapsed < 0 || elapsed > 120) result |= Gap;
  if (remaining <= 0) result |= Expired;
  if (temperature < -5500 || temperature >= 8500) result |= Fault;
  else if (temperature <= 0) result |= Frozen;
  else if (temperature < 200 || temperature > 3000) result |= Range;
  if (arrival && temperature > 800) result |= WarmArrival;
  return result;
}
