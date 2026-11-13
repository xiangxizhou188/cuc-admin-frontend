import { createVisualLayout, type VisualContext } from "../../backend/shared/product-visual";
// Explicitly isolated layout fixture approved by v3 §7, not real CUC facts.
export function connectorDemo(imageUrl:string,revision:string) {
  const scope={productId:"demo:connector",variantId:"demo:1-4+1-2"};
  const context:VisualContext={importId:"demo-only",demo:true,scope,factsVersion:"demo-visual-v3-1",
    base:{mediaId:"demo:existing-connector",revision,geometryVersion:`${revision}:full:0`,imageUrl},
    facts:[
      {id:"construction",key:"Demonstration structure",value:"Flared copper ends with hex nuts.",meaning:"descriptive",basis:"v3 §7 internal layout example; not CUC physical identity evidence",reviewerId:"demo-fixture",scope,status:"demo"},
      {id:"pipe-a-od",key:"Demonstration pipe A outer diameter",value:"1/4 in",meaning:"copper_tube_od",basis:"v3 §7 demonstration value only",reviewerId:"demo-fixture",scope,status:"demo"},
      {id:"pipe-b-od",key:"Demonstration pipe B outer diameter",value:"1/2 in",meaning:"copper_tube_od",basis:"v3 §7 demonstration value only",reviewerId:"demo-fixture",scope,status:"demo"},
    ]};
  const layout=createVisualLayout(context);layout.question="Which connection details and pipe sizes are shown?";
  layout.usageBasis="Internal v3 layout demonstration only; not confirmed CUC merchandise.";
  layout.headline.text="Connection details.";layout.headline.factIds=["construction"];
  layout.supporting.text="Flared copper ends with hex nuts.";layout.supporting.factIds=["construction"];
  layout.targets=[{id:"pipe-a",object:"copper_tube_straight",region:{x:.34,y:.49,width:.12,height:.12}},{id:"pipe-b",object:"copper_tube_straight",region:{x:.65,y:.60,width:.06,height:.08}}];
  layout.labels=[
    {factId:"pipe-a-od",text:"1/4 in OD",object:"pipe-a",at:{x:.074,y:.43},size:44,start:{x:.28,y:.44},target:{x:.386,y:.537}},
    {factId:"pipe-b-od",text:"1/2 in OD",object:"pipe-b",at:{x:.77,y:.87},size:44,start:{x:.75,y:.825},target:{x:.684,y:.635}},
  ];
  layout.reviewedGeometryVersion=context.base.geometryVersion;
  layout.alt="Close-up of flared copper line ends with hex nuts, labeled 1/4 in and 1/2 in OD.";
  layout.manual={copy:true,alt:true};
  return {context,layout,revision:"demo-readonly"};
}
