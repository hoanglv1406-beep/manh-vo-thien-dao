export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Tạo một phần tử rồi gắn luôn vào parent. */
export function nest<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const element = make(tag, className);
  parent?.append(element);
  return element;
}

/** Chỉ ghi vào trang khi giá trị thật sự đổi. */
export const cached = (write: (value: string) => void) => { let last = ""; return (value: string) => { if (value !== last) { last = value; write(value); } }; };
