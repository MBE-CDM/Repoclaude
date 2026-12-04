/** Libellé affiché d'une taille (XXL est présenté « 2XL » en boutique). */
export function sizeLabel(size: string): string {
  return size === "XXL" ? "2XL" : size;
}
