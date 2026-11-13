export type CopperRow = {row:number;sku:string;length:string;diameter:string;priceCents:number;quantity:number|null};

const headers = ["商品编码","商品名称","规格一(长度/型号)","规格二(管径组合)","零售价","库存"];
const cellText = (value:unknown) => typeof value==="string" || typeof value==="number" ? String(value).trim() : "";
export function parseCopperWorkbook(data:readonly (readonly unknown[])[]):CopperRow[] {
  const header=data.findIndex(row=>headers.every(name=>row.some(cell=>cellText(cell).normalize("NFKC")===name)));
  if(header<0)throw new Error("请选择已整理为「规格一」「规格二」的商品信息表。");
  const [sku,name,length,diameter,price,quantity]=headers.map(text=>data[header].findIndex(cell=>cellText(cell).normalize("NFKC")===text));
  const rows:CopperRow[]=[];
  data.slice(header+1).forEach((record,index)=>{
    const label=cellText(record[name]);
    const pipe=cellText(record[diameter]).normalize("NFKC").replace(/\s/g,"");
    if(!/^铜管\s*(?:\d+\s*FT)?$/i.test(label)||!pipe.includes("+"))return;
    const row=header+index+2;
    const code=cellText(record[sku]);
    const feet=cellText(record[length]).normalize("NFKC").replace(/\s/g,"").toUpperCase();
    const retail=cellText(record[price]);
    const stock=cellText(record[quantity]);
    if(!/^[A-Za-z0-9._-]{1,80}$/.test(code)||!/^[1-9]\d{0,3}FT$/.test(feet)||!/^[1-9]\d{0,2}\/[1-9]\d{0,2}\+[1-9]\d{0,2}\/[1-9]\d{0,2}$/.test(pipe)||
      !/^\d+(?:\.\d{1,2})?$/.test(retail)||Number(retail)<=0||Number(retail)>1_000_000||(stock&&!/^\d+$/.test(stock))||Number(stock)>1_000_000)
      throw new Error(`Excel 第 ${row} 行的规格、零售价或库存无效。`);
    rows.push({row,sku:code,length:feet,diameter:pipe,priceCents:Math.round(Number(retail)*100),quantity:stock?Number(stock):null});
  });
  if(!rows.length||rows.length>100)throw new Error("需要 1–100 条有双管规格的铜管记录。");
  return rows;
}
export const conflictingCopperRows = (rows:CopperRow[]) => rows.filter(row=>rows.some(other=>row!==other&&(row.sku.toUpperCase()===other.sku.toUpperCase()||(row.length===other.length&&row.diameter===other.diameter))));

export function parseCopperWorkbookSource(data:readonly (readonly unknown[])[], rows:readonly CopperRow[]):string {
  const header = data.find(row => headers.every(name => row.some(cell => cellText(cell).normalize("NFKC") === name)));
  const linkColumn = header?.findIndex(cell => ["来源商品链接", "来源链接", "商品链接", "链接", "URL"].includes(cellText(cell))) ?? -1;
  if (linkColumn < 0) throw new Error("请在 Excel 中添加「来源商品链接」列，并填写商品详情网址。");
  const links = new Map<string,string>();
  for (const row of rows) {
    const value = cellText(data[row.row - 1]?.[linkColumn]);
    if (!value) continue;
    let url:URL;
    try { url = new URL(value); }
    catch { throw new Error(`Excel 第 ${row.row} 行的链接无效，请填写完整网址。`); }
    if (url.protocol === "https:" && !url.port && !url.username && !url.password) {
      if (url.hostname === "www.vevor.com" && /^\/[a-z0-9-]+-c_\d+\/[a-z0-9-]+-p_\d+$/i.test(url.pathname)) {
        const link = url.origin + url.pathname;
        links.set(link, link);
        continue;
      }
      if (url.hostname === "www.amazon.com" || url.hostname === "amazon.com") {
        const asin = url.pathname.match(/^(?:\/[^/]+)?\/(?:dp|gp\/product)\/([a-z0-9]{10})(?:\/ref=[^/]+)?\/?$/i)?.[1];
        if (asin) {
          const link = `https://www.amazon.com/dp/${asin.toUpperCase()}`;
          links.set(link, link);
          continue;
        }
      }
    }
    throw new Error(`Excel 第 ${row.row} 行请填写 VEVOR 或 Amazon 美国站的商品详情链接。`);
  }
  if (links.size !== 1) throw new Error("每份双规格 Excel 需要填写一个系列代表链接。同一个链接可以重复填写。");
  return links.values().next().value!;
}
