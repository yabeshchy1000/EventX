export function dbErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;

  const withDriver = error as { 
    driverError?: { code?: string }; 
    code?: string
  };
  return withDriver.driverError?.code ?? withDriver.code;
}