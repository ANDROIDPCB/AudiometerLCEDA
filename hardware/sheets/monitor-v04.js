// Placed with tools/eda/draw-sheet.js only on the new page.
const p=(ref,lcsc,x,y,...nets)=>({ref,lcsc,x,y,pins:Object.fromEntries(nets.map((n,i)=>[i+1,n]))});
module.exports={
 name:'06_监测与指示',
 parts:[
   p('Q5','C15127',225,650,'PWR_GATE','BAT','BAT_SENSE_SW'),
   p('R53','C14675',450,670,'BAT_SENSE_SW','BAT_ADC'),
   p('R54','C14675',680,670,'BAT_ADC','GND'),
   p('C56','C1591',680,610,'BAT_ADC','GND'),
   p('R55','C98220',225,415,'3V3_D','PGOOD_N'),
   p('R56','C98220',225,490,'3V3_D','CHG_N'),
   p('Q6','C8545',465,480,'3V3_D','CHG_N','CHG_OD'),
   p('D6','C2286',730,500,'CHG_A','CHG_OD'),
   p('R60','C126358',945,500,'CHG_A','SYS'),
   p('D5','C965840',580,240,'LED_RED_K','3V3_D','LED_GREEN_K','LED_BLUE_K'),
   p('R57','C22548',260,250,'RGB_R_N','LED_RED_K'),
   p('R58','C23138',900,250,'LED_GREEN_K','RGB_G_N'),
   p('R59','C23138',900,210,'LED_BLUE_K','RGB_B_N'),
 ],
 routes:[
   ['BAT_SENSE_SW',['Q5.3','R53.1']],
   ['BAT_ADC',['R53.2','R54.1']],
   ['BAT_ADC',['C56.1',[565,610],[565,670]]],
   ['CHG_A',['D6.1','R60.1']],
   ['LED_RED_K',['R57.2','D5.1']],
   ['LED_GREEN_K',['D5.3','R58.1']],
   ['LED_BLUE_K',['D5.4',[770,220],[770,210],'R59.1']],
 ],
 wireLabels:[['BAT_SENSE_SW',320,670],['BAT_ADC',565,670],['CHG_A',835,500],['LED_RED_K',365,250],['LED_GREEN_K',705,250],['LED_BLUE_K',810,210]],
 notes:[
   ['01   原始电池电压采样     GPIO10  /  ADC1_CH9',115,785],
   ['机械开关联动 Q5，关机断开分压上臂。未确认电池在位时不报告电量。',115,745],
   ['02   充电与电源良好状态     GPIO21  /  GPIO47',115,555],
   ['D6 由充电器直接控制，机械关机时仍可显示。Q6 隔离未上电的主控。',560,410],
   ['03   系统状态     GPIO16 / 17 / 18 低有效',115,335],
   ['应答灯 D4 见第 5 页。给声开始不触发应答灯。',115,120],
 ],
};
