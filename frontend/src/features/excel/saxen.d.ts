declare module 'saxen' {
  type Attributes = Record<string, string>
  type Decode = (value: string) => string
  export class Parser {
    ns(mapping: Record<string, string>): this
    on(event: 'openTag', handler: (name: string, attributes: () => Attributes, decode: Decode) => void): this
    on(event: 'closeTag', handler: (name: string) => void): this
    on(event: 'text', handler: (value: string, decode: Decode) => void): this
    on(event: 'error' | 'warn' | 'attention', handler: () => void): this
    parse(xml: string): unknown
  }
}
