import ReactECharts from 'echarts-for-react';
import { useTheme } from '@/context/ThemeContext';

export function OperationalLineChart({ labels, series, format, height = 280 }: { labels:string[]; series:{name:string;values:(number|null)[]}[]; format:(value:number)=>string; height?:number }) {
  const { isDark } = useTheme();
  const foreground = isDark ? '#cbd5e1' : '#334155', border = isDark ? '#334155' : '#cbd5e1';
  const colors = isDark ? ['#34d399','#60a5fa'] : ['#047857','#1d4ed8'];
  return <div data-ui-contract="operational-chart" data-chart-theme={isDark ? 'midnight' : 'dawn'} className="min-w-0 bg-surface-1"><ReactECharts style={{height,width:'100%'}} notMerge option={{
    animation:false,backgroundColor:'transparent',color:colors,
    tooltip:{trigger:'axis',renderMode:'richText',backgroundColor:isDark?'#0f172a':'#ffffff',borderColor:border,textStyle:{color:foreground,fontSize:11},valueFormatter:(value:unknown)=>typeof value==='number'?format(value):'Not recorded'},
    legend:{top:4,textStyle:{color:foreground,fontSize:10},icon:'rect',itemWidth:10,itemHeight:3},
    grid:{top:42,left:12,right:12,bottom:14,containLabel:true},
    xAxis:{type:'category',data:labels,axisLine:{lineStyle:{color:border}},axisLabel:{color:foreground,fontSize:10,hideOverlap:true},axisTick:{show:false}},
    yAxis:{type:'value',axisLabel:{color:foreground,fontSize:10,formatter:(value:number)=>format(value)},splitLine:{lineStyle:{color:border,type:'dashed'}}},
    series:series.map((item,index)=>({name:item.name,type:'line',data:item.values,smooth:false,connectNulls:false,showSymbol:true,symbolSize:5,lineStyle:{width:2,color:colors[index%colors.length]},itemStyle:{color:colors[index%colors.length]}})),
  }} /></div>;
}
