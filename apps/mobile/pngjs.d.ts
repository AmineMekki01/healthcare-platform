declare module 'pngjs' {
  export class PNG {
    width: number;
    height: number;
    data: Uint8Array;

    constructor(options: { width: number; height: number; fill?: boolean });

    static sync: {
      write(png: PNG): Uint8Array;
    };
  }
}
