/** Leftover wiki markup that the saved page text still contains. */
export function tidy(value: string): string {
 return value
  .replace(/^\s*\|-\|[^=|]*=\s*/,'').replace(/\s*\|-\|[^|]*$/,'')
  .replace(/Location Context [^|]*?\.(?:png|jpe?g|webp)\|/gi,'')
  .replace(/^[\s.]*\]\]\s*/,'').replace(/\[\[(?:[^\]|]*\|)?|\]\]/g,'')
  .replace(/&rarr;/g,'→').replace(/&percnt;/g,'%').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ')
  .replace(/⁓\s*/g,'about ').trim();
}
/** "Fischmas 3#North Pole|North Pole" is how the wiki stores a linked section. */
export const placeName=(value:string)=>value.split('|').at(-1)!.split('#').at(-1)!.replace(/\s*\/\s*/g,' / ').trim()||value;
