import test from "node:test";
import assert from "node:assert/strict";
import { changeImagePlanRole, imageFocusByRole, resolveImagePlan } from "../shared/product-image-plan";

test("every image role has a usable focus without manual input",()=>{
  assert.equal(resolveImagePlan().question,imageFocusByRole.detail);
  for(const role of Object.keys(imageFocusByRole) as (keyof typeof imageFocusByRole)[]){
    const plan=resolveImagePlan({role,question:""});
    assert.ok(plan.question.trim().length>0&&plan.question.length<=250);
    assert.equal(plan.questionEdited,false);
  }
});
test("changing an untouched role updates the automatic focus",()=>{
  const plan=changeImagePlanRole(resolveImagePlan(),"included");
  assert.equal(plan.question,imageFocusByRole.included);
  assert.equal(changeImagePlanRole(plan,"construction").question,imageFocusByRole.construction);
});
test("manual focus survives role changes and resolution",()=>{
  const plan={...resolveImagePlan(),question:"只展示实际随货的两个部件",questionEdited:true};
  assert.equal(changeImagePlanRole(plan,"application").question,plan.question);
  assert.equal(resolveImagePlan(plan).question,plan.question);
});
test("existing custom content without an edit flag is protected",()=>{
  const plan={role:"detail" as const,question:"已有的人工图片重点"};
  assert.equal(changeImagePlanRole(plan,"hero").question,plan.question);
});
test("explicitly cleared manual content is not silently replaced",()=>{
  const plan={...resolveImagePlan(),question:"",questionEdited:true};
  assert.equal(resolveImagePlan(plan).question,"");
  assert.equal(changeImagePlanRole(plan,"catalog").question,"");
});
