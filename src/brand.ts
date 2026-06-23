export const PRODUCT_NAME = '100-yen-measure';

export function productImageFilename(dateStr: string): string {
  return `${PRODUCT_NAME}-${dateStr.replace(/\//g, '-')}.png`;
}
