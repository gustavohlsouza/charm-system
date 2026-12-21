import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";

export async function chooseNativeImage(source: "camera" | "gallery"): Promise<Blob> {
  const photo = await Camera.getPhoto({
    source: source === "camera" ? CameraSource.Camera : CameraSource.Photos,
    resultType: CameraResultType.Uri,
    quality: 85,
  });
  if (!photo.webPath) throw new Error("A imagem selecionada não está disponível.");
  const response = await fetch(photo.webPath);
  if (!response.ok) throw new Error("Não foi possível abrir a imagem.");
  return response.blob();
}
