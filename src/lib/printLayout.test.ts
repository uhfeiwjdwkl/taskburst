import {describe,it,expect} from 'vitest';
import {DEFAULT_PRINT_LAYOUT,printLayout} from './printLayout';
describe('print layout',()=>{
 it('keeps selected margins and event heights',()=>expect(printLayout(20,120)).toEqual({margin:20,eventHeight:120}));
 it('allows borderless pages and clamps to printable sizes',()=>{expect(printLayout(0,48)).toEqual({margin:0,eventHeight:48});expect(printLayout(100,300)).toEqual({margin:40,eventHeight:200});});
 it('uses defaults for invalid values',()=>expect(printLayout(NaN,NaN)).toEqual(DEFAULT_PRINT_LAYOUT));
});
