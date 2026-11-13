import type { VisualLayout } from "../../backend/shared/product-visual";

export type ProductImagePlan = {role:VisualLayout["role"];question:string;questionEdited?:boolean};
export const imageFocusByRole:Record<VisualLayout["role"],string>={
  catalog:"完整展示商品外形和可见部件",
  hero:"突出商品整体形态与主要外观",
  detail:"展示图片中可见的关键部件与细节",
  specification:"清楚展示已确认的尺寸、单位及对应部位",
  construction:"展示有依据的结构组成与部件关系",
  included:"展示已确认随货包含的物品和数量",
  application:"展示已确认的用途和使用场景",
};
export function resolveImagePlan(plan?:ProductImagePlan):ProductImagePlan {
  const role=plan?.role??"detail";
  const questionEdited=plan?.questionEdited??Boolean(plan?.question.trim());
  return {role,question:questionEdited?plan?.question??"":plan?.question.trim()?plan.question:imageFocusByRole[role],questionEdited};
}
export function changeImagePlanRole(plan:ProductImagePlan,role:VisualLayout["role"]):ProductImagePlan {
  const current=resolveImagePlan(plan);
  return {...current,role,question:current.questionEdited?current.question:imageFocusByRole[role]};
}
