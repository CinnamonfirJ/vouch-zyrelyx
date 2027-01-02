#include <Arduino.h>
#include <Preferences.h>
#include <LittleFS.h>
#include <SD.h>
#include <SPI.h>
#include <Wire.h>
#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <U8g2lib.h>
#include <ESP32Servo.h>
#include <sys/time.h>
#include "config.h"
#include "trusted_root.h"
#include "crypto_log.h"
#include "rules.h"

Preferences prefs;
DeviceIdentity identity;
WebServer server(80);
OneWire oneWire(PROBE_PIN);
DallasTemperature probe(&oneWire);
Servo latch;
#if VOUCH_OLED_SSD1306
U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2_R0,U8X8_PIN_NONE);
#else
U8G2_SH1106_128X64_NONAME_F_HW_I2C display(U8G2_R0,U8X8_PIN_NONE);
#endif
BLECharacteristic *tx=nullptr;
portMUX_TYPE inboxMux=portMUX_INITIALIZER_UNLOCKED;
String inbox,blePartial,output,serialLine;
bool ready=false,sdReady=false,oled=false,sensorPending=false,active=false,clockOK=false,profileOK=false,opened=false;
bool previousLid=false,previousRelease=false,integrityOK=true;
String relayNonce="relay";
int mask=Gap,temperature=0,lastTemperature=0,remaining=0,seq=0,boot=0,firstUseDays=0;
String shipment,tip="0",profileId,pairToken,pairPin;
uint32_t sampleStarted=0,lastSample=0,lastReading=0,displayAt=0,openedAt=0,pairUntil=0,lastSync=0;
uint64_t clockBase=0,clockMonotonic=0,firstUseAt=0;
uint64_t profileExpires=0;
int freezeWindow[6]={};int freezeCount=0;
int lightBaseline=-1;
uint64_t trustedNow(){return clockOK?clockBase+(esp_timer_get_time()/1000000-clockMonotonic):0;}
const char* source(){return VOUCH_BENCH?"simulated":"measured";}
String state(){return mask&Frozen?"DO NOT USE":mask?"HOLD":"WITHIN LABEL";}
void render(){
 if(!oled)return;
 display.clearBuffer();display.setFont(u8g2_font_6x10_tf);
 display.drawStr(0,9,"Vouch");display.drawStr(80,9,VOUCH_BENCH?"BENCH":"PROBE");
 display.drawHLine(0,12,128);
 display.setFont(u8g2_font_helvB12_tf);
 String label=opened?"OPEN ONCE":state();display.drawStr(0,29,label.c_str());
 display.setFont(u8g2_font_6x10_tf);
 String reading=active&&lastReading?String(temperature/100.0,2)+" C":"Temp: --";
 display.drawStr(0,42,reading.c_str());
 String line=pairUntil&&millis()<pairUntil?"Pair "+pairPin:(!clockOK?"Set trusted time":!profileOK?"Profile required":mask?"Review required":String(remaining/3600)+" h budget");
 display.drawStr(0,53,line.c_str());
 String footer=!ready?"Storage/key fault":!active?"Start a shipment":WiFi.status()==WL_CONNECTED?"Wi-Fi connected":"Offline logging";
 display.drawStr(0,63,footer.c_str());display.sendBuffer();
}
void emit(const String &s){Serial.println(s);if(output.length()<28000)output+=s+"\n";}
void persist(){
 prefs.putString("shipment",shipment);prefs.putString("profile",profileId);prefs.putInt("remaining",remaining);
 prefs.putInt("mask",mask);prefs.putBool("active",active);prefs.putULong64("firstUse",firstUseAt);
}
bool rawAppend(const String &line){
 File f=LittleFS.open("/journey.jsonl","a");if(!f)return false;
 size_t n=f.println(line);f.flush();bool ok=n==line.length()+2&&!f.getWriteError();f.close();
 if(sdReady){File full=SD.open("/journey.jsonl",FILE_APPEND);if(full){full.println(line);full.flush();full.close();}else sdReady=false;}
 return ok;
}
bool compact(){
 File f=LittleFS.open("/journey.jsonl","r");if(!f||f.size()<MAX_LOG_BYTES){if(f)f.close();return true;}
 // Preserve the last complete prefix in SD where available. Thinning creates a permanent HOLD.
 File critical=LittleFS.open("/critical.jsonl","a");
 while(f.available()){
  String line=f.readStringUntil('\n');JsonDocument r;
  if(!deserializeJson(r,line)&&String(r["type"]| "reading")!="reading"&&critical)critical.println(line);
 }
 f.close();if(critical)critical.close();
 if(LittleFS.exists("/prior.jsonl"))LittleFS.remove("/prior.jsonl");
 if(!LittleFS.rename("/journey.jsonl","/prior.jsonl"))return false;
 seq=0;tip="0";mask|=Gap;return true;
}
bool append(String type,JsonVariantConst value,String detail=""){
 if(!ready)return false;
 if(!compact()){mask|=Fault;opened=false;return false;}
 JsonDocument r;
 r["device_id"]=identity.id;r["shipment"]=shipment.length()?shipment:"unassigned";
 r["seq"]=++seq;r["boot_id"]=boot;r["time"]=trustedNow();
 r["time_trust"]=VOUCH_BENCH?"scenario":clockOK?"synced":"unknown";
 r["type"]=type;
 if(type=="reading")r["value"]=value.as<int>()/100.0;else r["value"]=value;
 r["source"]=source();r["prev_hash"]=tip;r["detail"]=detail;
 String body=canonical(r.as<JsonObjectConst>()),hash=digestOf(body),signature=identity.sign(body);
 r["version"]=1;r["hash"]=hash;r["signature"]=signature;
 String line;serializeJson(r,line);
 if(signature.length()!=128||hash.length()!=64||!rawAppend(line)){mask|=Fault;opened=false;ready=false;render();return false;}
 tip=hash;emit(line);return true;
}
void event(const String&type,int value,const String &detail=""){
 JsonDocument d;d["v"]=value;
 append(type,d["v"],detail);
 if(seq%10==0&&type!="checkpoint")append("checkpoint",d["v"],tip);
}
void recordState(const String &why){
 event("rule_check",mask,why);
 persist();
 render();
}
void closeLatch(){
 if(opened){opened=false;
#if VOUCH_SERVO && !VOUCH_BENCH
 latch.write(SERVO_LOCKED);
#endif
 event("lock",mask,"closed");}
}
void decide(const String &why){
 if(!ready||!integrityOK)mask|=Integrity;
 if(!active||!profileOK)mask|=Unverified;
 if(!VOUCH_BENCH&&profileExpires&&trustedNow()>profileExpires)mask|=Unverified;
 if(!clockOK)mask|=Gap;
 if(active&&!VOUCH_BENCH&&digitalRead(LID_PIN)==HIGH&&!opened)mask|=Doubt;
 if(lastReading&&millis()-lastReading>120000)mask|=Gap;
 if(mask)closeLatch();
 recordState(why);
}
bool verifyLog(){
 File f=LittleFS.open("/journey.jsonl","r");if(!f)return true;
 String previous="0";int expected=0;
 while(f.available()){
  String line=f.readStringUntil('\n');line.trim();if(!line.length())continue;
  JsonDocument r;
  if(deserializeJson(r,line)||r["device_id"].as<String>()!=identity.id||r["seq"].as<int>()!=++expected||
   r["prev_hash"].as<String>()!=previous||r["hash"].as<String>()!=digestOf(canonical(r.as<JsonObjectConst>()))||
   !verifyRaw(identity.point,canonical(r.as<JsonObjectConst>()),r["signature"].as<String>())){f.close();return false;}
  previous=r["hash"].as<String>();
 }
 f.close();seq=expected;tip=previous;return true;
}
bool loadProfile(const String &payload,const String &signature){
 if(!clockOK||!verifyRaw(PROFILE_PUBLIC_KEY,payload,signature))return false;
 // VOUCH_PROFILE|id|product_slug|seconds_budget|first_use_days|expiry|reviewed
 String part[7];int count=0,start=0;
 for(unsigned i=0;i<=payload.length();i++)if(i==payload.length()||payload[i]=='|'){
  if(count>=7)return false;part[count++]=payload.substring(start,i);start=i+1;
 }
 if(count!=7||part[0]!="VOUCH_PROFILE"||part[6]!="reviewed"||
 part[3].toInt()<=0||part[3].toInt()>30*86400||strtoull(part[5].c_str(),nullptr,10)<=trustedNow())return false;
 profileId=part[1];remaining=part[3].toInt();firstUseDays=part[4].toInt();
 profileExpires=strtoull(part[5].c_str(),nullptr,10);
 prefs.putString("profileText",payload);prefs.putString("profileSig",signature);return true;
}
String lastOverride;
bool applyOverride(JsonObjectConst command){
 if(!clockOK||!ready||!integrityOK||!active||!profileOK||opened)return false;
 // Re-evaluate freshness and the current flags before accepting any approval.
 // Do not log here: the signed approval is bound to the current log tip.
 if(!lastReading||millis()-lastReading>120000||
    (!VOUCH_BENCH&&profileExpires&&trustedNow()>profileExpires)||
    (!VOUCH_BENCH&&digitalRead(LID_PIN)==HIGH))return false;
 mask=judge(mask,temperature,0,remaining,1,0);
 if(!may_open(mask,1))return false;
 String payload=command["payload"]|"",sig=command["signature"]|"";
 if(payload.length()>700||!verifyRaw(PHARMACIST_PUBLIC_KEY,payload,sig))return false;
 // VOUCH_OVERRIDE|device_id|shipment|tip|expires|nonce|reason
 String p[7];int count=0,start=0;
 for(unsigned i=0;i<=payload.length();i++)if(i==payload.length()||payload[i]=='|'){
  if(count>=7)return false;p[count++]=payload.substring(start,i);start=i+1;
 }
 if(count!=7||p[0]!="VOUCH_OVERRIDE"||p[1]!=identity.id||p[2]!=shipment||p[3]!=tip||
 p[6].length()<3||p[5].length()<16||p[5]==prefs.getString("overrideNonce")||
 strtoull(p[4].c_str(),nullptr,10)<=trustedNow()||strtoull(p[4].c_str(),nullptr,10)>trustedNow()+900)return false;
 // Consume before moving the actuator. A storage failure prevents opening.
 if(!prefs.putString("overrideNonce",p[5]))return false;
 event("override",mask,payload);if(!ready)return false;
 opened=true;openedAt=millis();
#if VOUCH_SERVO && !VOUCH_BENCH
 latch.write(SERVO_OPEN);
#endif
 event("lock",mask,"override-open");render();return true;
}
void readTemperature(int t,bool valid){
 const uint32_t at=millis();
 const int elapsed=lastReading?(at-lastReading)/1000:0;
 if(!VOUCH_BENCH&&lastReading&&abs(t-lastTemperature)>500&&elapsed<60)valid=false;
 if(t==-12700||t==8500)valid=false;
 if(!valid){mask|=Fault;event("sensor_fault",t,"DS18B20 invalid");decide("sensor");return;}
 if(lastReading&&(t>800||lastTemperature>800))remaining-=elapsed;
 if(firstUseAt&&firstUseDays&&trustedNow()>=firstUseAt+uint64_t(firstUseDays)*86400)remaining=0;
 temperature=t;lastTemperature=t;lastReading=at;
 mask=judge(mask&~Unverified,t,elapsed,remaining,0,0);
 if(!profileOK)mask|=Unverified;
 event("reading",t);decide("reading");
 for(int i=0;i<5;i++)freezeWindow[i]=freezeWindow[i+1];freezeWindow[5]=t;freezeCount++;
 if(freezeCount>=6&&freezeWindow[1]<0&&freezeWindow[2]-freezeWindow[1]>15&&abs(freezeWindow[2]-freezeWindow[3])<25&&abs(freezeWindow[3]-freezeWindow[4])<25)event("freeze_signature",1,"dip rebound plateau");
}
bool paired(JsonObjectConst d){return pairToken.length()>0&&d["token"].as<String>()==pairToken;}
String snapshot(const String&nonce){
 JsonDocument d;d["device_id"]=identity.id;d["shipment"]=shipment;d["seq"]=seq;d["temperature"]=temperature;
 d["source"]=source();d["mask"]=mask;d["tip"]=tip;d["nonce"]=nonce;d["opened"]=opened;d["remaining"]=remaining;d["time"]=trustedNow();
 String body;serializeJson(d,body);
 JsonDocument out;out["payload"]=body;out["signature"]=identity.sign(body);out["public_key"]=identity.point;
 String s;serializeJson(out,s);return s;
}
String command(const String &line){
 JsonDocument d,result;
 if(deserializeJson(d,line)){result["error"]="Use newline-delimited JSON";String s;serializeJson(result,s);return s;}
 String cmd=d["command"]|"";
 if(cmd=="HELLO"){
  result["device_id"]=identity.id;result["public_key"]=identity.point;result["mode"]=source();
  result["service"]=SERVICE_UUID;result["rx"]=RX_UUID;result["tx"]=TX_UUID;
 }else if(cmd=="PAIR"){
  if(!pairUntil||millis()>pairUntil||d["pin"].as<String>()!=pairPin)result["error"]="Press BOOT for pairing code";
  else {pairToken=digestOf(String(esp_random())+String(esp_random()));prefs.putString("pairToken",pairToken);pairUntil=0;result["token"]=pairToken;}
 }else if(cmd=="HOLD"){
  mask|=Doubt;event("hold",mask,d["reason"]|"requested");decide("hold");result["state"]=state();
 }else if(cmd=="REQUEST_OPEN"){
  if(lastReading)mask=judge(mask,temperature,0,remaining,1,0);decide("request");
  if(may_open(mask,0)&&lastReading&&ready){
   event("open_authorized",mask,"normal-release");
   if(!ready){result["opened"]=false;String s;serializeJson(result,s);return s;}
   opened=true;openedAt=millis();
#if VOUCH_SERVO && !VOUCH_BENCH
   latch.write(SERVO_OPEN);
#endif
   event("lock",mask,"open-once");
  }
  result["opened"]=opened;result["state"]=state();
 }else if(cmd=="OVERRIDE"){
  result["accepted"]=applyOverride(d.as<JsonObjectConst>());
 }else if(!paired(d.as<JsonObjectConst>())){
  result["error"]="Pairing required";
 }else if(cmd=="TIME_SET"){
  uint64_t t=d["time"]|0ULL;
  if(t<1700000000ULL||t>4102444800ULL||(clockOK&&t<trustedNow()))result["error"]="Invalid or backwards time";
  else{clockBase=t;clockMonotonic=esp_timer_get_time()/1000000;clockOK=true;struct timeval tv;tv.tv_sec=t;tv.tv_usec=0;settimeofday(&tv,nullptr);event("clock_set",0,String(t));decide("clock");result["ok"]=true;}
 }else if(cmd=="START_SHIPMENT"){
  if(opened||active&&!(mask&(Expired|Frozen|Unverified|Gap|Doubt|Fault|Integrity)))result["error"]="Close existing journey first";
  else if(!clockOK)result["error"]="Set trusted time first";
  else{
   bool approved=loadProfile(d["profile"]["payload"]|"",d["profile"]["signature"]|"");
   if(VOUCH_BENCH&&d["profile"]=="demo"){approved=true;profileId="demo-wegovy";remaining=28*86400;firstUseDays=0;}
   String id=d["shipment"]|"";bool validId=id.length()>=8&&id.length()<=64;
   for(char ch:id)if(!isalnum(ch)&&ch!='-')validId=false;
   if(!approved||!validId)result["error"]="Reviewed signed profile and shipment required";
   else{
    if(LittleFS.exists("/journey.jsonl"))LittleFS.rename("/journey.jsonl","/completed-"+String(boot)+"-"+String(millis())+".jsonl");
    shipment=id;seq=0;tip="0";mask=Unverified;active=true;profileOK=true;lastReading=0;firstUseAt=0;
    event("start",0,profileId);decide("start");result["ok"]=true;
   }
  }
 }else if(cmd=="REPLAY"){
  if(!VOUCH_BENCH||!active)result["error"]="REPLAY is bench-only";
  else{int t=d["value"]|8500;readTemperature(t,t>=-5500&&t<8500);result["state"]=state();}
 }else if(cmd=="FIRST_USE"){
  if(!active||!clockOK)result["error"]="Active journey and trusted time required";
  else{if(!firstUseAt)firstUseAt=trustedNow();event("first_use",0);persist();result["ok"]=true;}
 }else if(cmd=="SYNC"){
  File f=LittleFS.open("/journey.jsonl","r");int skip=d["offset"]|0,n=0;
  JsonArray a=result["entries"].to<JsonArray>();int found=0;
  while(f&&f.available()){
   String row=f.readStringUntil('\n');if(n++<skip)continue;
   JsonDocument r;if(!deserializeJson(r,row)){a.add(r.as<JsonObjectConst>());found++;}if(found==8)break;
  }if(f)f.close();result["next"]=skip+found;result["total"]=seq;result["public_key"]=identity.point;
 }else if(cmd=="STATUS"){return snapshot(d["nonce"]|"");}
 else result["error"]="Unknown command";
 String out;serializeJson(result,out);return out;
}
class CommandReceiver:public BLECharacteristicCallbacks{
 void onWrite(BLECharacteristic*c)override{
  std::string value=c->getValue();
  // BLE callbacks enqueue; the main loop alone changes state or touches the servo.
  portENTER_CRITICAL(&inboxMux);
  for(char ch:value){
   if(ch=='\n'){if(inbox.isEmpty())inbox=blePartial;blePartial="";}
   else if(blePartial.length()<4096)blePartial+=ch;
   else blePartial="";
  }portEXIT_CRITICAL(&inboxMux);
 }
};
void startBLE(){
 BLEDevice::init(("Vouch-"+identity.id.substring(4,10)).c_str());
 BLEDevice::setMTU(185);
 auto svc=BLEDevice::createServer()->createService(SERVICE_UUID);
 tx=svc->createCharacteristic(TX_UUID,BLECharacteristic::PROPERTY_NOTIFY);
 tx->addDescriptor(new BLE2902());
 auto rx=svc->createCharacteristic(RX_UUID,BLECharacteristic::PROPERTY_WRITE);
 rx->setCallbacks(new CommandReceiver());svc->start();
 auto adv=BLEDevice::getAdvertising();adv->addServiceUUID(SERVICE_UUID);adv->setScanResponse(true);adv->start();
}
void setup(){
 Serial.begin(115200);Serial.setTimeout(50);
 pinMode(LED_PIN,OUTPUT);pinMode(0,INPUT_PULLUP);pinMode(LID_PIN,INPUT_PULLUP);pinMode(RELEASE_PIN,INPUT_PULLUP);
 Wire.begin(OLED_SDA,OLED_SCL);Wire.beginTransmission(0x3c);oled=Wire.endTransmission()==0;
 if(oled){display.begin();display.setContrast(180);render();}
#if VOUCH_SERVO && !VOUCH_BENCH
 latch.setPeriodHertz(50);latch.attach(SERVO_PIN,500,2400);latch.write(SERVO_LOCKED);
#endif
 if(!prefs.begin("vouch",false)||!identity.begin(prefs)){render();return;}
 if(!LittleFS.begin(!prefs.isKey("boot"))){render();return;}
 boot=prefs.getInt("boot",0)+1;prefs.putInt("boot",boot);
 pairToken=prefs.getString("pairToken");shipment=prefs.getString("shipment");
 active=prefs.getBool("active",false);remaining=prefs.getInt("remaining",0);
 mask=prefs.getInt("mask",Gap)|Gap;firstUseAt=prefs.getULong64("firstUse",0);
 ready=true;integrityOK=verifyLog();if(!integrityOK)mask|=Integrity;
 sdReady=SD.begin(SD_CS);probe.begin();probe.setResolution(12);probe.setWaitForConversion(false);
 event("power_on",boot,"unknown restart gap");decide("boot");
 pairPin=String(100000+esp_random()%900000);pairUntil=millis()+60000;render();startBLE();
 WiFi.begin(VOUCH_WIFI_SSID,VOUCH_WIFI_PASSWORD);
 server.on("/decision",HTTP_GET,[]{decide("remote check");server.send(200,"application/json",snapshot(server.arg("nonce")));});
 server.on("/command",HTTP_POST,[]{server.send(200,"application/json",command(server.arg("plain")));});
 server.begin();
#if VOUCH_IMU
 Wire.beginTransmission(0x68);Wire.write(0x6b);Wire.write(0);Wire.endTransmission();
#endif
}
void loop(){
 if(!ready){digitalWrite(LED_PIN,(millis()/150)%2);render();delay(20);return;}
 server.handleClient();
 static uint32_t pressedAt=0;static bool pairedButton=false;
 if(!digitalRead(0)){
  if(!pressedAt)pressedAt=millis();
  if(!pairedButton&&millis()-pressedAt>2000){pairPin=String(100000+esp_random()%900000);pairUntil=millis()+60000;pairedButton=true;render();}
 }else{
  if(pressedAt&&millis()-pressedAt<1500&&VOUCH_BENCH){mask|=Doubt;event("lid",1,"BOOT button");decide("lid");}
  pressedAt=0;pairedButton=false;
 }
 bool lid=digitalRead(LID_PIN)==HIGH,release=digitalRead(RELEASE_PIN)==LOW;
 if(lid!=previousLid){previousLid=lid;if(active){event("lid",lid);if(lid&&!opened)mask|=Doubt;decide("lid");}}
 if(release&&!previousRelease){mask|=Gap;event("manual_release",1);decide("release");}previousRelease=release;
 if(opened&&millis()-openedAt>5000)closeLatch();
 if(active&&lastReading&&millis()-lastReading>120000&&!(mask&Gap)){mask|=Gap;decide("gap");}
 if(active&&!VOUCH_BENCH){
  if(!sensorPending&&millis()-lastSample>=SAMPLE_MS){lastSample=millis();sampleStarted=millis();probe.requestTemperatures();sensorPending=true;}
  if(sensorPending&&millis()-sampleStarted>=800){float t=probe.getTempCByIndex(0);sensorPending=false;readTemperature(lround(t*100),isfinite(t)&&t!=DEVICE_DISCONNECTED_C);}
 }
 static uint32_t sensorAt=0;
 if(active&&millis()-sensorAt>1000){
  sensorAt=millis();
#if VOUCH_LIGHT
  int light=analogRead(LIGHT_PIN);
  if(lightBaseline<0)lightBaseline=light;
  if(abs(light-lightBaseline)>1000&&!opened){mask|=Doubt;event("light",light);decide("light");}
  lightBaseline=light;
#endif
#if VOUCH_IMU
  Wire.beginTransmission(0x68);Wire.write(0x3b);
  if(!Wire.endTransmission(false)&&Wire.requestFrom(0x68,6)==6){
   int x=int16_t(Wire.read()<<8|Wire.read()),y=int16_t(Wire.read()<<8|Wire.read()),z=int16_t(Wire.read()<<8|Wire.read());
   long magnitude=abs(x)+abs(y)+abs(z);
   if(magnitude>45000){event("movement",magnitude);mask|=Doubt;decide("movement");}
  }
#endif
 }
 while(Serial.available()){
  char c=Serial.read();
  if(c=='\n'){emit(command(serialLine));serialLine="";}
  else if(serialLine.length()<4096)serialLine+=c;else serialLine="";
 }
 String pending;
 portENTER_CRITICAL(&inboxMux);if(inbox.length()){pending=inbox;inbox="";}portEXIT_CRITICAL(&inboxMux);
 if(pending.length())emit(command(pending));
 static uint32_t txAt=0;
 if(tx&&output.length()&&millis()-txAt>40){txAt=millis();String chunk=output.substring(0,160);output.remove(0,chunk.length());tx->setValue(chunk.c_str());tx->notify();}
 if(millis()-displayAt>1000){displayAt=millis();render();}
 digitalWrite(LED_PIN,opened||!mask?HIGH:(millis()/(mask&Frozen?120:650))%2);
 // Optional HTTPS relay. System clock is only set from a paired TIME_SET.
 if(active&&WiFi.status()==WL_CONNECTED&&strlen(VOUCH_SYNC_URL)&&strlen(VOUCH_SYNC_TOKEN)&&millis()-lastSync>RELAY_MS){
  lastSync=millis();WiFiClientSecure client;
  HTTPClient http;http.setTimeout(3000);
  // Configure a trusted CA in secrets.h with VOUCH_CA_PEM for actual relay upload.
#ifdef VOUCH_CA_PEM
  client.setCACert(VOUCH_CA_PEM);
  if(http.begin(client,VOUCH_SYNC_URL)){
   http.addHeader("Authorization",String("Bearer ")+VOUCH_SYNC_TOKEN);http.addHeader("Content-Type","application/json");
   int status=http.POST(snapshot(relayNonce));
   if(status==200){
    JsonDocument reply;
    if(!deserializeJson(reply,http.getString())){
     String action=reply["command"]|"",nonce=reply["nonce"]|"";
     if((action=="REQUEST_OPEN"||action=="HOLD")&&nonce.length()==shipment.length()+33&&nonce.startsWith(shipment+":")&&nonce!=relayNonce){
      JsonDocument request;request["command"]=action;
      String line;serializeJson(request,line);emit(command(line));relayNonce=nonce;
      lastSync=millis()-(RELAY_MS-750);
     }
    }
   }
   http.end();
  }
#endif
 }
 delay(3);
}

