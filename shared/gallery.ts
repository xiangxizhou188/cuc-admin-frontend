export type GalleryLocale="en"|"zh"|"es";
export type GalleryItem={src:string;mediaId:string;position:number;title:string;body:string;alt:string};
export type GalleryConfig={title:string;description:string;items:GalleryItem[]};
const copy={
 en:["A more considered way to buy.","We focus on the supplies used most, with practical pack sizes and clear product information.","Focused on the essentials.","A purposeful range of commonly used supplies.","Practical by the pack.","Coils, packs, and kits—with quantities clearly stated.","Clear from the start.","Dimensions, materials, and contents available before you order."],
 zh:["更周到的采购方式。","聚焦常用材料，提供实用包装和清楚的商品信息。","专注日常所需。","用心挑选的常用材料。","包装实用。","整卷、整包或套装，数量清楚标明。","购买前看清楚。","下单前查看尺寸、材料和包装内容。"],
 es:["Una forma más cuidada de comprar.","Nos centramos en los suministros de uso habitual, con formatos prácticos e información clara.","Centrados en lo esencial.","Una selección de suministros de uso habitual.","Formatos prácticos.","Rollos, paquetes y kits, con cantidades claras.","Claridad desde el principio.","Consulta dimensiones, materiales y contenido antes de comprar."]
};
export function defaultGallery(locale:GalleryLocale):GalleryConfig{const c=copy[locale];return {title:c[0],description:c[1],items:["/media/supplies-warehouse-poster-v1.webp","/home-supplies-banner.webp","/airnova-home-hero-v3.png"].map((src,i)=>({src,mediaId:"",position:[50,75,78][i],title:c[2+i*2],body:c[3+i*2],alt:""}))}}
export function readGallery(body:string|undefined,locale:GalleryLocale):GalleryConfig{
 const fallback=defaultGallery(locale);if(!body)return fallback;
 try{const c=JSON.parse(body);if(typeof c.title!=="string"||!c.title.trim()||typeof c.description!=="string"||!Array.isArray(c.items)||c.items.length>12)return fallback;
 const items=c.items.filter((i:GalleryItem)=>i&&typeof i.title==="string"&&typeof i.body==="string"&&(typeof i.mediaId==="string"&&/^[a-zA-Z0-9_-]+$/.test(i.mediaId)||typeof i.src==="string"&&/^\/(?!\/)[^\\\s]+$/.test(i.src))).map((i:GalleryItem)=>({...i,alt:typeof i.alt==="string"?i.alt:"",position:Number.isFinite(i.position)?Math.min(100,Math.max(0,i.position)):50}));
 if(items.length!==c.items.length)return fallback;return {title:c.title,description:c.description,items};
 }catch{return fallback}
}
