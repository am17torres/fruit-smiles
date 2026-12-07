// A growing byte buffer, for writing binary files (the replay's GIF and WebP) a byte at a time. Little-endian.
export class ByteWriter {
  #a = new Uint8Array(1 << 16);
  #n = 0;

  // makes room for k more bytes, doubling the buffer as needed
  #room(k) {
    if (this.#n + k > this.#a.length) {
      const b = new Uint8Array(Math.max(this.#a.length * 2, this.#n + k));
      b.set(this.#a.subarray(0, this.#n));
      this.#a = b;
    }
  }

  byte(v) {
    this.#room(1);
    this.#a[this.#n++] = v;
  }

  bytes(v) {
    this.#room(v.length);
    this.#a.set(v, this.#n);
    this.#n += v.length;
  }

  u16(v) {
    this.#room(2);
    this.#a[this.#n++] = v & 255;
    this.#a[this.#n++] = (v >> 8) & 255;
  }

  u32(v) {
    this.u16(v & 65535);
    this.u16(v >>> 16);
  }

  // an ASCII string, one byte a character
  str(t) {
    for (let i = 0; i < t.length; i++) this.byte(t.charCodeAt(i));
  }

  // what has been written (a view of the buffer, not a copy)
  out() {
    return this.#a.subarray(0, this.#n);
  }
}
