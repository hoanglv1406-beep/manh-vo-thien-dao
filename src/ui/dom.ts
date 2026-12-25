export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Chỉ ghi vào trang khi giá trị thật sự đổi. */
export const cached = (write: (value: string) => void) => { let last = ""; return (value: string) => { if (value !== last) { last = value; write(value); } }; };
