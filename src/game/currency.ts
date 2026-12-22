// All calculations settle to fen; UI and public save fields remain in yuan.
export const yuan = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100
export const monetary = (v: number) =>
  Number.isFinite(v) && v >= 0 && Number.isSafeInteger(Math.round(v * 100)) && yuan(v) === v
