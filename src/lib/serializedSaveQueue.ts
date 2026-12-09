export class SerializedSaveQueue {
  private tail: Promise<void> = Promise.resolve();

  enqueue<T>(save: () => Promise<T>): Promise<T> {
    const operation = this.tail.then(save, save);
    this.tail = operation.then(() => undefined, () => undefined);
    return operation;
  }
}
