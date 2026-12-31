// Bench firmware. No actuator is attached or driven.
#if __has_include("wifi_local.h")
#include "wifi_local.h"
#include <WiFi.h>
#include <WebServer.h>
WebServer server(80);
#endif
#include <Arduino.h>
#include <Preferences.h>
#include <LittleFS.h>
#include <mbedtls/ecdsa.h>
#include <mbedtls/sha256.h>
#include "rules.h"

Preferences prefs;
mbedtls_ecdsa_context key;
String tip="0", shipment;
int mask=Gap, seq=0, boot, lastTemp;
int remaining=28*86400;
bool ready=false, active=false;
unsigned long lastRow;
int randomBytes(void*, unsigned char *out, size_t n){ esp_fill_random(out,n); return 0; }
String hexBytes(const unsigned char* data,size_t n){
  String s;
  char buf[3];
  for(size_t i=0;i<n;i++){ snprintf(buf,3,"%02x",data[i]); s+=buf; }
  return s;
}
bool setupKey(){
  mbedtls_ecdsa_init(&key);
  unsigned char d[32], pub[65];
  size_t size;
  if(!prefs.isKey("key")){
    if(mbedtls_ecdsa_genkey(&key,MBEDTLS_ECP_DP_SECP256R1,randomBytes,nullptr) ||
       mbedtls_mpi_write_binary(&key.d,d,32) || prefs.putBytes("key",d,32)!=32)return false;
  }else if(prefs.getBytes("key",d,32)!=32 ||
    mbedtls_ecp_group_load(&key.grp,MBEDTLS_ECP_DP_SECP256R1) ||
    mbedtls_mpi_read_binary(&key.d,d,32) ||
    mbedtls_ecp_mul(&key.grp,&key.Q,&key.d,&key.grp.G,randomBytes,nullptr))return false;
  if(mbedtls_ecp_point_write_binary(&key.grp,&key.Q,MBEDTLS_ECP_PF_UNCOMPRESSED,&size,pub,65))return false;
  Serial.println("P256 "+hexBytes(pub,size));
  return true;
}
bool record(String type,int temp){
  String line=shipment+","+String(boot)+","+String(++seq)+","+String(millis())+",simulated,"+type+","+String(temp)+","+String(mask)+","+tip;
  unsigned char digest[32],sig[80];
  size_t length;
  if(mbedtls_sha256_ret((const unsigned char*)line.c_str(),line.length(),digest,0) ||
    mbedtls_ecdsa_write_signature(&key,MBEDTLS_MD_SHA256,digest,32,sig,&length,randomBytes,nullptr) ||
    mbedtls_ecdsa_read_signature(&key,digest,32,sig,length))return false;
  tip=hexBytes(digest,32);
  line+=","+tip+","+hexBytes(sig,length)+"\n";
  File log=LittleFS.open("/bench.csv","a");
  if(!log || log.print(line)!=line.length() || log.getWriteError())return false;
  log.close();
  Serial.print(line);
  return true;
}
void event(String type){
  if(!record(type,lastTemp)){ mask|=Fault; active=false; Serial.println("HOLD storage/signature error"); return; }
  Serial.println(mask&Frozen?"SIMULATED DO NOT USE":mask?"SIMULATED HOLD":"SIMULATED WITHIN LABEL");
}
void setup(){
  Serial.begin(115200);
  pinMode(2,OUTPUT); pinMode(0,INPUT_PULLUP);
  if(!prefs.begin("vouch",false) || !setupKey())return;
  // Format only on initial provisioning.
  if(!LittleFS.begin(!prefs.isKey("boot")))return;
  boot=prefs.getInt("boot",0)+1;
  ready=prefs.putInt("boot",boot)>0;
#ifdef VOUCH_SSID
  WiFi.begin(VOUCH_SSID,VOUCH_PASSWORD);
  server.on("/decision",HTTP_GET,[]{
    String nonce=server.arg("nonce");
    if(!ready||!active||nonce.length()!=32||strspn(nonce.c_str(),"0123456789abcdef")!=32){
      server.send(409,"text/plain","No active trip");return;
    }
    int decision=mask;
    if(millis()-lastRow>120000)decision|=Gap;
    if(!(decision&Unverified))decision=judge(decision,lastTemp,0,remaining,1,0);
    String payload=nonce+","+shipment+","+String(seq)+","+String(lastTemp)+","+String(decision)+","+tip+",simulated";
    unsigned char hash[32],signature[80]; size_t n;
    if(mbedtls_sha256_ret((const unsigned char*)payload.c_str(),payload.length(),hash,0)||
      mbedtls_ecdsa_write_signature(&key,MBEDTLS_MD_SHA256,hash,32,signature,&n,randomBytes,nullptr)){
      server.send(500,"text/plain","HOLD");return;
    }
    server.send(200,"text/plain",payload+","+hexBytes(signature,n));
  });
  server.begin();
#endif
  Serial.println("SIMULATED HOLD - start a new bench journey");
}
void loop(){
#ifdef VOUCH_SSID
  static bool announced=false;
  if(WiFi.status()==WL_CONNECTED){
    if(!announced){Serial.println(WiFi.localIP());announced=true;}
    server.handleClient();
  }
#endif
  digitalWrite(2,!mask || (millis()/(mask&Frozen?120:650))%2);
  if(!ready)return;
  static bool down=false;
  bool pressed=!digitalRead(0);
  if(active && pressed && !down){ mask|=Doubt; event("lid"); }
  down=pressed;
  if(active && !(mask&Gap) && millis()-lastRow>120000){ mask|=Gap; event("gap"); }
  if(!Serial.available())return;
  String cmd=Serial.readStringUntil('\n'); cmd.trim();
  if(cmd=="SYNC"){
    File f=LittleFS.open("/bench.csv","r");
    while(f && f.available()) Serial.write(f.read());
  }else if(cmd=="START_SHIPMENT"){
    shipment=String(boot)+"-"+String(esp_random(),HEX);
    seq=0; tip="0"; active=true; mask=Unverified; lastTemp=0; remaining=28*86400; lastRow=millis(); event("start");
  }else if(!active)Serial.println("HOLD");
  else if(cmd.startsWith("REPLAY ")){
    String raw=cmd.substring(7);
    int t=raw.toInt();
    if(String(t)!=raw || t < -5500 || t>8500){mask|=Fault; event("fault"); return;}
    if(!(mask&Unverified) && (t>800 || lastTemp>800))remaining-=30;
    lastTemp=t;
    mask=judge(mask&~Unverified,t,30,remaining,0,0);
    lastRow=millis(); event("reading");
  }else if(cmd=="REQUEST_OPEN"){
    if(!(mask&Unverified))mask=judge(mask,lastTemp,0,remaining,1,0);
    event("request");
  }else if(cmd=="HOLD"){mask|=Doubt; event("hold");}
  else Serial.println("Unsupported command");
}
