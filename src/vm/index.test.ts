import { getPracticeVm } from './index';

describe('issue 21: the fake VM', () => {
  it('cannot be turned on from the page without a test build (VITE_VM_FAKE)', async () => {
    window.__vmFake = {};
    const vm = getPracticeVm();
    // jsdom has no Web Locks: the real VM refuses, the fake would not.
    await expect(vm.probe()).rejects.toMatchObject({ reason: 'unsupported-browser' });
  });
});
