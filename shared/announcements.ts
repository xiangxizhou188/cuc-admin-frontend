export type Announcement = { id:string; text:string; href:string; enabled:boolean };
export type AnnouncementConfig = { enabled:boolean; items:Announcement[] };
export const defaultAnnouncements:AnnouncementConfig = {
  enabled:true,
  items:[
    {id:"rewards",text:"Shop more, earn more—with up to 10% cash back.",href:"/membership",enabled:true},
    {id:"welcome",text:"Get $10 off $100 or more—one coupon per account, valid for 1 month.",href:"/register",enabled:true},
    {id:"referrals",text:"Your connections, rewarded—4% on friends’ orders, 1% on their referrals’ orders.",href:"/account/referrals",enabled:true},
  ],
};
export function announcementHref(value:unknown):value is string {
  return typeof value==="string"&&value.length<=500&&/^\/(?!\/)[^\\\s\u0000-\u001f\u007f]*$/.test(value);
}
export function readAnnouncements(body?:string|null):AnnouncementConfig {
  if(body==null)return defaultAnnouncements;
  try{
    const value=JSON.parse(body);
    if(typeof value.enabled!=="boolean"||!Array.isArray(value.items)||value.items.length>8)return defaultAnnouncements;
    const ids=new Set<string>();
    const items:Announcement[]=value.items.map((item:Announcement)=>{
      if(!item||typeof item.id!=="string"||!item.id||ids.has(item.id)||typeof item.text!=="string"||!item.text.trim()||item.text.length>160||!announcementHref(item.href)||typeof item.enabled!=="boolean")throw new Error("Invalid announcement");
      ids.add(item.id);
      return {id:item.id,text:item.text.trim(),href:item.href,enabled:item.enabled};
    });
    return {enabled:value.enabled,items};
  }catch{return defaultAnnouncements;}
}
