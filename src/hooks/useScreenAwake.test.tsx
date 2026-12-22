import {renderHook,waitFor,act} from '@testing-library/react';
import {describe,it,expect,vi} from 'vitest';
import {useScreenAwake} from './useScreenAwake';
describe('screen awake',()=>{
 it('only locks when running and releases when stopped',async()=>{
  const release=vi.fn(async()=>{});const request=vi.fn(async()=>({released:false,release,addEventListener:vi.fn()}));
  Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request}});
  const hook=renderHook(({enabled})=>useScreenAwake(enabled),{initialProps:{enabled:false}});
  expect(request).not.toHaveBeenCalled();hook.rerender({enabled:true});await waitFor(()=>expect(hook.result.current.active).toBe(true));
  hook.rerender({enabled:false});expect(release).toHaveBeenCalledTimes(1);hook.unmount();
 });
 it('does not release a shared lock while another card needs it',async()=>{
  const release=vi.fn(async()=>{});const request=vi.fn(async()=>({released:false,release,addEventListener:vi.fn()}));Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request}});
  const a=renderHook(()=>useScreenAwake(true));await waitFor(()=>expect(a.result.current.active).toBe(true));const b=renderHook(()=>useScreenAwake(true));a.unmount();expect(release).not.toHaveBeenCalled();b.unmount();expect(release).toHaveBeenCalledTimes(1);
 });
});
