#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <mbedtls/ecdsa.h>
#include <mbedtls/sha256.h>
static int rng(void*,unsigned char* out,size_t n){esp_fill_random(out,n);return 0;}
static String hexOf(const unsigned char* p,size_t n){
 String out;char b[3];for(size_t i=0;i<n;i++){snprintf(b,3,"%02x",p[i]);out+=b;}return out;
}
static bool unhex(const String &s,unsigned char* out,size_t n){
 if(s.length()!=n*2)return false;
 for(size_t i=0;i<n;i++){
  char a=s[i*2],b=s[i*2+1];
  if(!isxdigit(a)||!isxdigit(b))return false;
  out[i]=strtoul(s.substring(i*2,i*2+2).c_str(),nullptr,16);
 }return true;
}
static String digestOf(const String&s){
 unsigned char d[32];if(mbedtls_sha256_ret((const unsigned char*)s.c_str(),s.length(),d,0))return "";return hexOf(d,32);
}
static bool verifyRaw(const String &point,const String &payload,const String &signature){
 unsigned char p[65],sig[64],hash[32];
 if(!unhex(point,p,65)||!unhex(signature,sig,64)||p[0]!=4)return false;
 mbedtls_ecdsa_context k;mbedtls_ecdsa_init(&k);
 mbedtls_mpi r,s;mbedtls_mpi_init(&r);mbedtls_mpi_init(&s);
 bool ok=!mbedtls_ecp_group_load(&k.grp,MBEDTLS_ECP_DP_SECP256R1)&&
 !mbedtls_ecp_point_read_binary(&k.grp,&k.Q,p,65)&&!mbedtls_ecp_check_pubkey(&k.grp,&k.Q)&&
 !mbedtls_mpi_read_binary(&r,sig,32)&&!mbedtls_mpi_read_binary(&s,sig+32,32)&&
 !mbedtls_sha256_ret((const unsigned char*)payload.c_str(),payload.length(),hash,0)&&
 !mbedtls_ecdsa_verify(&k.grp,hash,32,&k.Q,&r,&s);
 mbedtls_mpi_free(&r);mbedtls_mpi_free(&s);mbedtls_ecdsa_free(&k);return ok;
}
class DeviceIdentity {
 mbedtls_ecdsa_context k;
 public:String point,id;
 bool begin(Preferences &prefs){
  mbedtls_ecdsa_init(&k);unsigned char priv[32],pub[65];size_t n=0;
  if(!prefs.isKey("key")){
   if(mbedtls_ecdsa_genkey(&k,MBEDTLS_ECP_DP_SECP256R1,rng,nullptr)||mbedtls_mpi_write_binary(&k.d,priv,32)||prefs.putBytes("key",priv,32)!=32)return false;
  }else if(prefs.getBytes("key",priv,32)!=32||mbedtls_ecp_group_load(&k.grp,MBEDTLS_ECP_DP_SECP256R1)||
   mbedtls_mpi_read_binary(&k.d,priv,32)||mbedtls_ecp_mul(&k.grp,&k.Q,&k.d,&k.grp.G,rng,nullptr))return false;
  memset(priv,0,32);
  if(mbedtls_ecp_point_write_binary(&k.grp,&k.Q,MBEDTLS_ECP_PF_UNCOMPRESSED,&n,pub,65))return false;
  point=hexOf(pub,n);id="vch_"+digestOf(point).substring(0,12);return true;
 }
 String sign(const String &payload){
  unsigned char hash[32],sig[64];mbedtls_mpi r,s;mbedtls_mpi_init(&r);mbedtls_mpi_init(&s);
  bool ok=!mbedtls_sha256_ret((const unsigned char*)payload.c_str(),payload.length(),hash,0)&&
   !mbedtls_ecdsa_sign(&k.grp,&r,&s,&k.d,hash,32,rng,nullptr)&&
   !mbedtls_mpi_write_binary(&r,sig,32)&&!mbedtls_mpi_write_binary(&s,sig+32,32);
  mbedtls_mpi_free(&r);mbedtls_mpi_free(&s);return ok?hexOf(sig,64):"";
 }
};
static String canonical(JsonObjectConst row){
 JsonDocument d;
 d["version"]=1;d["device_id"]=row["device_id"];d["shipment"]=row["shipment"];
 d["seq"]=row["seq"];d["boot_id"]=row["boot_id"];d["time"]=row["time"];
 d["time_trust"]=row["time_trust"];d["type"]=row["type"];d["value"]=row["value"];
 d["source"]=row["source"];d["prev_hash"]=row["prev_hash"];d["detail"]=row["detail"];
 String out;serializeJson(d,out);return out;
}

