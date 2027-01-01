import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  validateOemInput,
  type OemContact,
  type OemContactInput,
} from './validation';

const COLLECTION = 'oemContacts';
export const PAGE_SIZE = 200;

function mapDoc(snapshot: QueryDocumentSnapshot): OemContact {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    phone: String(data.phone ?? ''),
    company: String(data.company ?? ''),
    product: typeof data.product === 'string' ? data.product : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    createdAt: (data.createdAt as Timestamp | null) ?? null,
    updatedAt: (data.updatedAt as Timestamp | null) ?? null,
  };
}

export interface FetchContactsResult {
  contacts: OemContact[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchOemContactsPage(
  ownerId: string,
  cursor?: QueryDocumentSnapshot | null,
): Promise<FetchContactsResult> {
  try {
    const baseRef = collection(db, COLLECTION);
    const q = cursor
      ? query(baseRef, where('ownerId', '==', ownerId), startAfter(cursor), limit(PAGE_SIZE))
      : query(baseRef, where('ownerId', '==', ownerId), limit(PAGE_SIZE));

    const snap = await getDocs(q);
    const contacts = snap.docs.map(mapDoc);
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      contacts,
      lastDoc,
      hasMore: snap.docs.length === PAGE_SIZE,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION);
  }
}

export async function fetchOemContactsCount(ownerId: string): Promise<number> {
  try {
    const q = query(collection(db, COLLECTION), where('ownerId', '==', ownerId));
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, COLLECTION);
  }
}

export async function createOemContact(
  ownerId: string,
  rawInput: OemContactInput,
): Promise<string> {
  const { valid, sanitized, errors } = validateOemInput(rawInput);
  if (!valid) {
    const firstErr = Object.values(errors)[0] ?? 'Invalid contact details.';
    throw new Error(firstErr);
  }

  try {
    const docRef = await addDoc(collection(db, COLLECTION), {
      ownerId,
      name: sanitized.name,
      phone: sanitized.phone,
      company: sanitized.company,
      product: sanitized.product,
      notes: sanitized.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COLLECTION);
  }
}

export async function updateOemContact(
  contact: OemContact,
  rawInput: OemContactInput,
): Promise<{ updated: boolean; sanitized: Required<OemContactInput> }> {
  const { valid, sanitized, errors } = validateOemInput(rawInput);
  if (!valid) {
    const firstErr = Object.values(errors)[0] ?? 'Invalid contact details.';
    throw new Error(firstErr);
  }

  const patch: Record<string, unknown> = {};
  if (sanitized.name !== contact.name) patch.name = sanitized.name;
  if (sanitized.phone !== contact.phone) patch.phone = sanitized.phone;
  if (sanitized.company !== contact.company) patch.company = sanitized.company;
  if (sanitized.product !== contact.product) patch.product = sanitized.product;
  if (sanitized.notes !== contact.notes) patch.notes = sanitized.notes;

  if (Object.keys(patch).length === 0) {
    return { updated: false, sanitized };
  }

  patch.updatedAt = serverTimestamp();

  const path = `${COLLECTION}/${contact.id}`;
  try {
    await updateDoc(doc(db, COLLECTION, contact.id), patch);
    return { updated: true, sanitized };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOemContact(contactId: string): Promise<void> {
  const path = `${COLLECTION}/${contactId}`;
  try {
    await deleteDoc(doc(db, COLLECTION, contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkCreateOemContacts(
  ownerId: string,
  rawInputs: OemContactInput[],
  onProgress?: (completed: number, total: number) => void,
): Promise<{ inserted: number; skippedInvalid: number }> {
  const validItems: Required<OemContactInput>[] = [];
  let skippedInvalid = 0;

  for (const item of rawInputs) {
    const { valid, sanitized } = validateOemInput(item);
    if (valid) {
      validItems.push(sanitized);
    } else {
      skippedInvalid++;
    }
  }

  const CHUNK_SIZE = 300;
  let inserted = 0;

  for (let i = 0; i < validItems.length; i += CHUNK_SIZE) {
    const slice = validItems.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of slice) {
      const ref = doc(collection(db, COLLECTION));
      batch.set(ref, {
        ownerId,
        name: item.name,
        phone: item.phone,
        company: item.company,
        product: item.product,
        notes: item.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      inserted += slice.length;
      onProgress?.(inserted, validItems.length);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, COLLECTION);
    }
  }

  return { inserted, skippedInvalid };
}
