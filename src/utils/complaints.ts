import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export type ComplaintSource = "munchi" | "order_followup";

export interface ComplaintInput {
  source: ComplaintSource;
  customerName: string;
  customerPhone: string;
  orderId: string;
  orderDetails: string;
  restaurantName: string;
  restaurantPhone?: string;
  description: string;
  photoDataUrl?: string;
}

export async function saveComplaint(
  complaint: ComplaintInput,
  documentId?: string,
): Promise<string> {
  const hasOrderReference = complaint.orderId.trim() || complaint.orderDetails.trim();
  if (
    !complaint.customerName.trim() ||
    !complaint.customerPhone.trim() ||
    !hasOrderReference ||
    !complaint.restaurantName.trim() ||
    !complaint.description.trim()
  ) {
    throw new Error("Complaint is missing required customer, order, restaurant, or description details.");
  }
  if (complaint.photoDataUrl && complaint.photoDataUrl.length > 100 * 1024) {
    throw new Error("Complaint photo evidence exceeds the allowed size.");
  }
  const complaintRef = documentId
    ? doc(db, "contact_messages", documentId)
    : doc(collection(db, "contact_messages"));
  await setDoc(complaintRef, {
    source: complaint.source,
    customerName: complaint.customerName.trim(),
    customerPhone: complaint.customerPhone.trim(),
    orderId: complaint.orderId.trim(),
    orderDetails: complaint.orderDetails.trim(),
    restaurantName: complaint.restaurantName.trim(),
    restaurantPhone: complaint.restaurantPhone?.trim() || "",
    description: complaint.description.trim(),
    ...(complaint.photoDataUrl ? { photoDataUrl: complaint.photoDataUrl } : {}),
    type: "munchi_complaint",
    status: "pending",
    createdAt: serverTimestamp(),
  });
  return complaintRef.id;
}
