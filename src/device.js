/** True on phones and tablets. Add ?touch to the address to try the touch layout on a computer. */
export const MOBILE = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
