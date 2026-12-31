// Millimetres. Print components separately; fit and calibrate with an empty box.
// part = guide, bolt, eye, link, servo_mount, assembly
part="assembly";
$fn=40;
module guide(){
 difference(){
  cube([56,24,12]);
  translate([-1,8,4])cube([58,8,6]); // through channel
  // Elongated mounting slots allow alignment with the lid eye.
  for(x=[9,47])for(y=[4,20])hull(){
   translate([x-2,y,-1])cylinder(h=14,r=1.8);
   translate([x+2,y,-1])cylinder(h=14,r=1.8);
  }
  translate([24,8,9])cube([22,8,4]); // travel slot for pin/manual pull
 }
}
module bolt(){
 union(){
  cube([50,7,5]);
  translate([35,3.5,5])cylinder(h=5,r=1.5);
  translate([23,0,5])cube([8,7,5]); // finger release tab
 }
}
module eye(){
 difference(){
  cube([12,24,17]);
  translate([-1,8,4])cube([14,8,6]);
  for(y=[4,20])translate([6,y,-1])cylinder(h=19,r=1.8);
 }
}
module link(){
 difference(){
  hull(){cylinder(h=2.5,r=4);translate([32,0,0])cylinder(h=2.5,r=4);}
  translate([0,0,-1])cylinder(h=5,r=1.7);
  // Slot accommodates crank motion without forcing the slider sideways.
  hull(){translate([27,0,-1])cylinder(h=5,r=1.7);translate([35,0,-1])cylinder(h=5,r=1.7);}
 }
}
module servo_mount(){
 difference(){
  cube([39,24,12]);
  translate([8,5,2])cube([23.5,13,12]);
  for(x=[4,35])translate([x,11.5,-1])cylinder(h=15,r=1.2);
  for(x=[5,34])translate([x,21,-1])cylinder(h=15,r=1.8);
 }
}
if(part=="guide")guide();
else if(part=="bolt")bolt();
else if(part=="eye")eye();
else if(part=="link")link();
else if(part=="servo_mount")servo_mount();
else{
 color("lightgray")guide();
 color("dodgerblue")translate([18,8.5,4.5])bolt();
 color("orange")translate([58,0,0])eye();
 color("lightgray")translate([0,32,0])servo_mount();
}

