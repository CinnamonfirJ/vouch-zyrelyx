#include "../firmware/src/rules.h"
int main(){
  for(int flags=0;flags<512;flags++){
    if(may_open(flags,0)!=(flags==0))return 10;
    if(may_open(flags,1)!=(flags==WarmArrival))return 11;
  }
  int mask=0;
  int trip[]={400,200,-140,-120,-40,200,400,500};
  for(int t:trip)
    mask=judge(mask,t,30,3600,0,0);
  for(int i=0;i<100;i++){
    mask=judge(mask,500,0,3600,1,0);
    if(!(mask&Frozen))return 1;
  }
  if(judge(0,400,30,3600,1,0)!=0)return 2;
  if(judge(0,900,30,3600,1,0)!=WarmArrival)return 3;
  if(judge(0,400,300,3600,1,0)!=Gap)return 4;
  return 0;
}
