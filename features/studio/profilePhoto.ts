import { normalizeStudentProfile } from "@/lib/domain/account-profile";

export async function readProfilePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  ) {
    throw new Error("Choose a JPG, PNG, or WebP image up to 8 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser couldn't prepare the image.");
    const side = Math.min(image.width, image.height);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const photo = canvas.toDataURL("image/jpeg", 0.8);
    if (!normalizeStudentProfile({ photo }).studentProfile?.photo) {
      throw new Error("Choose a smaller or less detailed image.");
    }
    return photo;
  } finally {
    image.close();
  }
}
