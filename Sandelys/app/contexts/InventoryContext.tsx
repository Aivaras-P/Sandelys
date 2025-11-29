import { addDoc, collection, deleteDoc, doc, getDocs, updateDoc } from "firebase/firestore";
import React, { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { db } from "../api/firebase";
import { useAuth } from "./AuthContext";

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  quantity: number;
  addedAt: Date;
  addedBy: string;
}

interface InventoryContextProps {
  items: InventoryItem[];
  addItem: (item: Omit<InventoryItem, "id" | "addedAt">) => Promise<void>;
  updateQuantity: (itemId: string, newQuantity: number) => Promise<void>;
  removeItem: (itemId: string, amount: number) => Promise<void>;
  fetchItems: () => Promise<void>;
}

const InventoryContext = createContext<InventoryContextProps | undefined>(undefined);

export const InventoryProvider = ({ children }: { children: ReactNode }) => {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const { user } = useAuth();

  const itemsCollection = collection(db, "inventory");

  const fetchItems = async () => {
    if (!user) return;
    const snapshot = await getDocs(itemsCollection);
    const data = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      addedAt: doc.data().addedAt?.toDate ? doc.data().addedAt.toDate() : new Date(),
    })) as InventoryItem[];
    setItems(data);
  };

  const addItem = async (item: Omit<InventoryItem, "id" | "addedAt">) => {
    if (!user) return;
    const existing = items.find(i => i.name === item.name);
    if (existing) {
      await updateQuantity(existing.id, existing.quantity + item.quantity);
    } else {
      await addDoc(itemsCollection, {
        ...item,
        quantity: item.quantity,
        addedAt: new Date(),
        addedBy: user.email,
      });
    }
    await fetchItems();
  };


  const updateQuantity = async (itemId: string, newQuantity: number) => {
    if (!user) return;
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    if (newQuantity <= 0) {
      await deleteDoc(doc(db, "inventory", itemId));
    } else {
      await updateDoc(doc(db, "inventory", itemId), { quantity: newQuantity });
    }
    await fetchItems();
  };

  const removeItem = async (itemId: string, amount: number) => {
    if (!user) return;
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    const remaining = item.quantity - amount;

    if (remaining <= 0) {
      await deleteDoc(doc(db, "inventory", itemId));
    } else {
      await updateDoc(doc(db, "inventory", itemId), { quantity: remaining });
    }

    await fetchItems();
  };

  useEffect(() => {
    fetchItems();
  }, [user]);

  return (
    <InventoryContext.Provider
      value={{
        items,
        addItem,
        updateQuantity,
        removeItem,
        fetchItems
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

export const useInventory = () => {
  const context = useContext(InventoryContext);
  if (!context) throw new Error("useInventory must be used within InventoryProvider");
  return context;
};
