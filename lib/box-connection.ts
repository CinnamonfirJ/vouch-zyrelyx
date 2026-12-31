export const SERVICE = "76bd1000-1c14-4de7-b261-fb749752a199",
  RX = "76bd1001-1c14-4de7-b261-fb749752a199",
  TX = "76bd1002-1c14-4de7-b261-fb749752a199";
export class BoxConnection {
  buffer = "";
  pending: any;
  writer: any;
  reader: any;
  device: any;
  port: any;
  onEntry: (row: any) => void = () => {};
  feed(chunk: string) {
    this.buffer += chunk;
    while (this.buffer.includes("\n")) {
      const end = this.buffer.indexOf("\n"),
        line = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      try {
        const data = JSON.parse(line);
        if (data.version === 1) this.onEntry(data);
        else if (this.pending) {
          this.pending.resolve(data);
          this.pending = null;
        }
      } catch {}
    }
  }
  async bluetooth() {
    this.device = await (navigator as any).bluetooth.requestDevice({
      filters: [{ services: [SERVICE] }],
    });
    const server = await this.device.gatt.connect(),
      service = await server.getPrimaryService(SERVICE);
    this.writer = await service.getCharacteristic(RX);
    const tx = await service.getCharacteristic(TX);
    await tx.startNotifications();
    tx.addEventListener("characteristicvaluechanged", (e: any) =>
      this.feed(new TextDecoder().decode(e.target.value)),
    );
  }
  async usb() {
    this.port = await (navigator as any).serial.requestPort();
    await this.port.open({ baudRate: 115200 });
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    const decode = new TextDecoder();
    (async () => {
      try {
        while (true) {
          const r = await this.reader.read();
          if (r.done) break;
          this.feed(decode.decode(r.value, { stream: true }));
        }
      } catch {
        this.pending?.reject(Error("Disconnected"));
      }
    })();
  }
  async command(data: any) {
    if (this.pending) throw Error("Wait for the previous command");
    const reply = new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null;
        reject(Error("Board did not answer"));
      }, 15000);
      this.pending = {
        resolve: (v: any) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject,
      };
    });
    try {
      const bytes = new TextEncoder().encode(JSON.stringify(data) + "\n");
      for (let i = 0; i < bytes.length; i += 150) {
        const chunk = bytes.slice(i, i + 150);
        if (this.port) await this.writer.write(chunk);
        else await this.writer.writeValueWithResponse(chunk);
      }
    } catch (error) {
      this.pending?.reject(error);
      this.pending = null;
    }
    return reply;
  }
  async close() {
    try {
      await this.reader?.cancel();
      this.reader?.releaseLock();
      this.writer?.releaseLock();
      await this.port?.close();
      this.device?.gatt?.disconnect();
    } catch {}
  }
}
