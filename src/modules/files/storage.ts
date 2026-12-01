export interface PresignedUpload {
  uploadUrl: string;
  storageKey: string;
}

export interface StorageAdapter {
  presignUpload(
    orgId: string,
    orderId: string,
    file: { filename: string; contentType: string; sizeBytes: number },
  ): Promise<PresignedUpload>;
  presignDownload(storageKey: string): Promise<string>;
}
