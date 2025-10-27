export const ok = (data: any = {}, meta: Record<string, any> = {}) => ({ ok: true, data, ...meta });
export const err = (message = "Something went wrong", code?: string, extra?: any) =>
  ({ ok: false, error: { message, code, ...extra } });

export function getPagination(params: { page?: number | string; pageSize?: number | string }, max = 100) {
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = Math.min(max, Math.max(1, Number(params.pageSize ?? 20) || 20));
  const skip = (page - 1) * pageSize;
  const take = pageSize;
  return { page, pageSize, skip, take };
}

export function isMongoId(v?: string | null) {
  return typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
}

export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  keys.forEach((k) => {
    if (k in obj) (out as any)[k] = obj[k];
  });
  return out;
}
