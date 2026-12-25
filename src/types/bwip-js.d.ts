declare module "bwip-js" {
  type BarcodeOptions = Record<string, string | number | boolean>;
  const bwipjs: {
    toSVG(options: BarcodeOptions): string;
  };
  export default bwipjs;
}
