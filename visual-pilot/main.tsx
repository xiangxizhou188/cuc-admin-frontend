import { createRoot } from "react-dom/client";
import { ProductVisualEditor } from "../app/product-visual-editor";
import { connectorDemo } from "./fixture";
import "./style.css";
declare const __PILOT_BASE__:string;
declare const __PILOT_REVISION__:string;
const data=connectorDemo(__PILOT_BASE__,__PILOT_REVISION__);
createRoot(document.getElementById("root")!).render(<main><p>内部版式演示 · 不代表 CUC 商品或已确认规格 · 禁止采用</p><ProductVisualEditor initial={data}/><section><h3>对应 HTML 参数（同一演示事实）</h3><dl>{data.context.facts.filter(f=>f.meaning==="copper_tube_od").map(f=><div key={f.id}><dt>{f.key}</dt><dd>{f.value} OD</dd></div>)}</dl></section></main>);
