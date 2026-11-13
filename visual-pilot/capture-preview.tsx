import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CaptureSourceGallery } from "../app/product-capture-tasks";
import type { ProductImagePlan } from "../shared/product-image-plan";
import "../app/globals.css";

// Layout-only fixture: reuses the real gallery, no task creation or model calls.
const root="/@fs/Users/xizhouxiang/Documents/HVAC PARTS/outputs/cuc-copper-visual-pilot/";
const images=[...Array.from({length:6},(_,index)=>`${root}reference/source-${index+1}.jpg`),`${root}generation-recovery/raw/coil.webp`];
function Preview(){
  const [selected,setSelected]=useState(images.slice(1));
  const [plans,setPlans]=useState<Record<string,ProductImagePlan>>({});
  return <main style={{maxWidth:1120,margin:"24px auto",padding:"0 16px"}}><h2>来源图布局 · 本地预览</h2><section className="capture-task-panel"><div className="capture-record-meta"><h4>待确认 AI 图</h4><span>链接采集</span></div><CaptureSourceGallery images={images} generated={new Set([images[0]!])} selected={selected} plans={plans} onToggle={url=>setSelected(current=>current.includes(url)?current.filter(item=>item!==url):[...current,url])} onPlan={(url,plan)=>setPlans(current=>({...current,[url]:plan}))}/></section></main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
