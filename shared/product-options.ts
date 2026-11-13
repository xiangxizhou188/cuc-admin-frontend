export type ProductOption={name:string;values:string[]};
export type OptionVariant={id?:string;optionValues?:Record<string,string>;isActive?:boolean};
export function combinationKey(options:ProductOption[],values:Record<string,string>){return JSON.stringify(options.map(option=>values[option.name]??""))}
export function validateOptions(options:ProductOption[],variants:OptionVariant[]){
 if(options.length>3)throw new Error("最多支持三级规格。");
 const names=options.map(o=>o.name.trim().toLowerCase());
 if(new Set(names).size!==names.length||names.some(n=>!n))throw new Error("规格名称不能为空或重复。");
 for(const option of options)if(!option.values.length||option.values.some(v=>!v.trim())||new Set(option.values.map(v=>v.trim().toLowerCase())).size!==option.values.length)throw new Error("规格值不能为空或重复。");
 if(!options.length)return;
 const keys=new Set<string>();
 for(const variant of variants){
  if(variant.isActive===false)continue;
  const values=variant.optionValues??{};
  if(Object.keys(values).length!==options.length||options.some(o=>!o.values.includes(values[o.name]??"")))throw new Error("每个启用 SKU 必须选择完整且有效的规格组合。");
  const key=combinationKey(options,values);if(keys.has(key))throw new Error("同一商品不能有重复的规格组合。");keys.add(key);
 }
}
export function structuredOptions(options:ProductOption[],variants:OptionVariant[]){return options.length>0&&variants.length>0&&variants.every(v=>options.every(o=>o.values.includes(v.optionValues?.[o.name]??"")))}
export function selectOption(options:ProductOption[],variants:OptionVariant[],selection:Record<string,string>,index:number,value:string){
 const next:Record<string,string>={};
 for(let i=0;i<options.length;i++){const name=options[i]!.name,candidate=i===index?value:selection[name];if(!candidate)break;const test={...next,[name]:candidate};if(!variants.some(v=>Object.entries(test).every(([key,val])=>v.optionValues?.[key]===val)))break;next[name]=candidate}
 return next;
}
