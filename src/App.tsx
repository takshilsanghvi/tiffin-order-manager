import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  onSnapshot, 
  doc, 
  setDoc, 
  updateDoc,
  Timestamp,
  where,
  writeBatch,
  getDoc
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged,
  type User as FirebaseUser
} from 'firebase/auth';
import { 
  MapPin, 
  ShoppingBag, 
  ChefHat, 
  Truck, 
  CheckCircle, 
  Settings, 
  Phone, 
  User as UserIcon,
  Utensils,
  Plus,
  Trash2,
  Camera,
  Info,
  Navigation,
  Copy,
  Map,
  MessageCircle,
  ExternalLink,
  Minus,
  AlertTriangle,
  Home,
  Download,
  History,
  DollarSign,
  Wallet,
  MessageSquare,
  Share2,
  AlertCircle
} from 'lucide-react';

// --- CONFIGURATION START ---
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = 'tiffin-service-main';

// --- Types ---
type Zone = 'JC' | 'NYC';
type Diet = 'Regular' | 'Jain' | 'Swaminarayan';
type MealType = 'Full Tiffin' | 'One Sabzi';

interface MenuData {
  fixedItems: string;
  vegOptions: string[];
  priceOneSabzi: number;
  priceFullTiffin: number;
  imageUrl: string;
  date: string;
}

interface TiffinItem {
  id: string;
  type: MealType;
  diet: Diet;
  selectedVeg?: string;
  customization?: string;
  price: number;
  count: number; 
}

interface Order {
  id: string;
  customerName: string;
  phone: string;
  address: string; 
  zone: Zone;
  tiffins: TiffinItem[];
  total: number;
  timestamp: any; 
  status: 'pending' | 'delivered';
  paymentStatus: 'unpaid' | 'paid';
  dateString?: string; 
}

const normalizePhone = (p: string) => p.replace(/[^0-9]/g, '');

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [view, setView] = useState<'customer' | 'admin'>('customer');
  const [authError, setAuthError] = useState<string | null>(null);
  
  useEffect(() => {
    const initAuth = async () => {
      try {
        await signInAnonymously(auth);
      } catch (e: any) {
        console.error("Authentication Error:", e);
        if (e.code === 'auth/configuration-not-found' || e.code === 'auth/admin-restricted-operation') {
          setAuthError("SETUP REQUIRED: You need to enable 'Anonymous' sign-in in your Firebase Console.");
        } else if (e.code === 'auth/api-key-not-valid') {
          setAuthError("API KEY ERROR: The API Key in the code is invalid.");
        } else {
          setAuthError(e.message || "Unknown Auth Error");
        }
      }
    };
    
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubscribe();
  }, []);

  if (authError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-red-50 p-6 text-center">
        <AlertCircle className="w-16 h-16 text-red-600 mb-4" />
        <h2 className="text-2xl font-bold text-red-800 mb-2">Setup Required</h2>
        <p className="text-red-700 mb-6 font-medium">{authError}</p>
        
        <div className="bg-white p-6 rounded-xl shadow-lg text-left max-w-md border border-red-100">
          <h3 className="font-bold text-gray-800 mb-2">How to fix this in 1 minute:</h3>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-gray-600">
            <li>Go to <a href="https://console.firebase.google.com/" target="_blank" className="text-blue-600 underline">Firebase Console</a></li>
            <li>Click on your project (<b>{firebaseConfig.projectId}</b>)</li>
            <li>In the left menu, click <b>Build</b> {'>'} <b>Authentication</b></li>
            <li>Click <b>Get Started</b></li>
            <li>Click the <b>Sign-in method</b> tab</li>
            <li>Click <b>Anonymous</b> and toggle it to <b>Enable</b></li>
            <li>Click <b>Save</b></li>
          </ol>
        </div>
        <button onClick={() => window.location.reload()} className="mt-8 bg-red-600 text-white px-6 py-3 rounded-full font-bold hover:bg-red-700">I Fixed It, Reload!</button>
      </div>
    );
  }

  if (!user) return <div className="flex h-screen items-center justify-center bg-orange-50 text-orange-600 font-bold animate-pulse">Connecting to Tiffin Service...</div>;

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-800">
      {view === 'customer' ? (
        <CustomerView onAdminRequest={() => setView('admin')} user={user} />
      ) : (
        <AdminView onBack={() => setView('customer')} user={user} />
      )}
    </div>
  );
}

function CustomerView({ onAdminRequest, user }: { onAdminRequest: () => void, user: FirebaseUser }) {
  const [menu, setMenu] = useState<MenuData>({
    fixedItems: 'Loading...',
    vegOptions: [],
    priceOneSabzi: 16,
    priceFullTiffin: 19,
    imageUrl: '',
    date: 'Today'
  });

  const [zone, setZone] = useState<Zone>('JC');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [apt, setApt] = useState('');
  const [zip, setZip] = useState('');
  
  const [savedDetails, setSavedDetails] = useState(false);
  const [addressWarning, setAddressWarning] = useState<string | null>(null);

  const [cart, setCart] = useState<TiffinItem[]>([
    { id: '1', type: 'Full Tiffin', diet: 'Regular', price: 19, count: 1 }
  ]);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unpaidOrders, setUnpaidOrders] = useState<Order[]>([]);

  // Load Menu
  useEffect(() => {
    if (!user || !db) return;
    const menuRef = doc(db, 'artifacts', appId, 'public', 'data', 'daily_menu', 'today');
    const unsub = onSnapshot(menuRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as MenuData;
        setMenu(data);
        setCart(prev => prev.map(item => ({
          ...item,
          price: item.type === 'Full Tiffin' ? data.priceFullTiffin : data.priceOneSabzi
        })));
      } else {
        // Default menu for fresh DB
        setMenu({
            fixedItems: 'Dal, Rice, Roti',
            vegOptions: ['Paneer', 'Mix Veg'],
            priceOneSabzi: 16,
            priceFullTiffin: 19,
            imageUrl: 'https://images.unsplash.com/photo-1585937421612-70a008356f36?w=800',
            date: new Date().toLocaleDateString()
        })
      }
    });
    return () => unsub();
  }, [user]);

  // Initial Load from Local Storage
  useEffect(() => {
    const saved = localStorage.getItem('tiffin_user_details_v2'); 
    if (saved) {
      const parsed = JSON.parse(saved);
      setName(parsed.name || '');
      setPhone(parsed.phone || '');
      setStreet(parsed.street || '');
      setApt(parsed.apt || '');
      setZip(parsed.zip || '');
      setZone(parsed.zone || 'JC');
      setSavedDetails(true);
    }
  }, []);

  // Live Bill Listener (CRASH PROOFED)
  useEffect(() => {
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone || cleanPhone.length < 7 || !db) {
      setUnpaidOrders([]);
      return;
    }
    
    // SIMPLIFIED QUERY: Only search by phone to prevent Index Errors
    const q = query(
      collection(db, 'artifacts', appId, 'public', 'data', 'orders'), 
      where('phone', '==', cleanPhone)
    );
    
    // Added Error Callback so app doesn't crash on permissions error
    const unsubscribe = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => {
        const docData = d.data();
        const dateString = docData.dateString || (docData.timestamp?.toDate ? docData.timestamp.toDate().toLocaleDateString() : 'Unknown Date');
        return { id: d.id, ...docData, dateString } as Order;
      }).filter(order => order.paymentStatus === 'unpaid'); // Filter in Javascript
      
      setUnpaidOrders(data);
    }, (error) => {
      console.log("Billing check skipped (new user or permissions):", error);
    });

    return () => unsubscribe();
  }, [phone, user]);

  const handleZipChange = (val: string) => {
    setZip(val);
    const isNJZip = val.startsWith('07') || val.startsWith('08');
    const isNYZip = val.startsWith('10') || val.startsWith('11');

    if (isNYZip && zone === 'JC') {
      setZone('NYC');
      setAddressWarning("Switched to NYC based on Zip Code (+$1)");
      setTimeout(() => setAddressWarning(null), 3000);
    } else if (isNJZip && zone === 'NYC') {
      setZone('JC');
      setAddressWarning("Switched to Jersey City based on Zip Code");
      setTimeout(() => setAddressWarning(null), 3000);
    }
  };

  const getPrice = (type: MealType) => {
    let base = type === 'Full Tiffin' ? menu.priceFullTiffin : menu.priceOneSabzi;
    if (zone === 'NYC') base += 1; 
    return base;
  };

  const calculateTotal = () => {
    return cart.reduce((acc, item) => acc + (getPrice(item.type) * item.count), 0);
  };

  const addTiffin = () => {
    const newItem: TiffinItem = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'Full Tiffin',
      diet: 'Regular',
      price: getPrice('Full Tiffin'),
      count: 1
    };
    setCart([...cart, newItem]);
  };

  const removeTiffin = (id: string) => {
    if (cart.length > 1) {
      setCart(cart.filter(item => item.id !== id));
    }
  };

  const updateTiffin = (id: string, updates: Partial<TiffinItem>) => {
    setCart(cart.map(item => {
      if (item.id === id) {
        return { ...item, ...updates };
      }
      return item;
    }));
  };

  const incrementCount = (id: string) => {
    setCart(cart.map(item => item.id === id ? { ...item, count: item.count + 1 } : item));
  };

  const decrementCount = (id: string) => {
    setCart(cart.map(item => item.id === id ? { ...item, count: Math.max(1, item.count - 1) } : item));
  };

  const handleOrder = async () => {
    if (!name || !phone || !street || !zip) {
      alert("Please fill in name, phone, street, and zip code.");
      return;
    }
    if (!db) return;
    setLoading(true);

    const cleanPhone = normalizePhone(phone);
    localStorage.setItem('tiffin_user_details_v2', JSON.stringify({ name, phone: cleanPhone, street, apt, zip, zone }));
    const fullAddress = `${street}${apt ? ', Apt ' + apt : ''}, ${zip}`;

    const orderData: Omit<Order, 'id'> = {
      customerName: name,
      phone: cleanPhone,
      address: fullAddress,
      zone,
      tiffins: cart.map(item => ({...item, price: getPrice(item.type)})),
      total: calculateTotal(),
      timestamp: Timestamp.now(),
      status: 'pending',
      paymentStatus: 'unpaid',
      dateString: new Date().toLocaleDateString() 
    };

    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'orders'), orderData);
      setOrderPlaced(true);
      setCart([{ id: Math.random().toString(36), type: 'Full Tiffin', diet: 'Regular', price: 0, count: 1 }]); 
    } catch (e) {
      console.error(e);
      alert("Error placing order: " + e);
    }
    setLoading(false);
  };

  const shareWebsite = () => {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({
        title: 'Daily Tiffin Service',
        text: 'Order your fresh home-cooked meal here!',
        url: url,
      }).catch(console.error);
    } else {
      navigator.clipboard.writeText(url);
      alert("Link copied! Paste it in your WhatsApp group.");
    }
  };

  const totalUnpaid = unpaidOrders.reduce((acc, order) => acc + order.total, 0);

  if (orderPlaced) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6 bg-green-50 text-center">
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-6">
          <CheckCircle className="w-10 h-10 text-green-600" />
        </div>
        <h2 className="text-3xl font-bold text-green-800 mb-2">Order Placed!</h2>
        <p className="text-green-700 mb-8">We will deliver to {zone}.</p>
        <button onClick={() => setOrderPlaced(false)} className="bg-green-600 text-white px-6 py-3 rounded-full font-semibold shadow-lg hover:bg-green-700 transition">Place Another Order</button>
      </div>
    );
  }

  return (
    <div className="pb-28">
      {totalUnpaid > 0 && (
        <div className="bg-red-600 text-white p-4 sticky top-0 z-20 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-red-100" />
              <div>
                <p className="text-xs text-red-200 font-bold uppercase">Pending Weekly Bill</p>
                <p className="text-xl font-bold">${totalUnpaid}</p>
              </div>
            </div>
            <button 
              onClick={() => {
                navigator.clipboard.writeText("123-456-7890"); 
                alert("Zelle Number Copied: 123-456-7890");
              }}
              className="bg-white text-red-600 px-4 py-2 rounded-lg text-xs font-bold shadow active:bg-gray-100"
            >
              Pay Now (Zelle)
            </button>
          </div>
          <div className="mt-2 pt-2 border-t border-red-500 text-xs text-red-100 flex flex-wrap gap-2">
            {unpaidOrders.slice(0, 3).map(o => (
              <span key={o.id} className="bg-red-700 px-2 py-1 rounded">{o.dateString}: ${o.total}</span>
            ))}
            {unpaidOrders.length > 3 && <span>+ {unpaidOrders.length - 3} more</span>}
          </div>
        </div>
      )}

      <div className="relative h-72 bg-gray-900">
        <img src={menu.imageUrl || "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=800"} alt="Menu" className="w-full h-full object-cover opacity-70" onError={(e) => (e.currentTarget.src = "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=800")} />
        
        <button 
          onClick={shareWebsite}
          className="absolute top-4 right-4 bg-white/20 backdrop-blur-md p-2 rounded-full text-white hover:bg-white/30 transition shadow-lg z-10"
          title="Share Website"
        >
          <Share2 className="w-5 h-5" />
        </button>

        <div className="absolute bottom-0 left-0 w-full bg-gradient-to-t from-black via-black/60 to-transparent p-6 text-white">
          <span className="bg-orange-600 text-xs font-bold px-2 py-1 rounded mb-2 inline-block uppercase tracking-wider">{menu.date}</span>
          <h1 className="text-3xl font-bold mb-2">Today's Special</h1>
          <div className="flex flex-wrap gap-2">
            {menu.vegOptions.map((veg, i) => (
              <span key={i} className="bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full text-sm font-medium border border-white/30">{veg}</span>
            ))}
          </div>
          <p className="mt-3 text-sm text-gray-300 flex items-center gap-2"><Info className="w-4 h-4" />Includes: {menu.fixedItems}</p>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 -mt-4 relative z-10">
        {addressWarning && (
          <div className="bg-blue-600 text-white text-sm p-3 rounded-lg mb-4 shadow-lg flex items-center gap-2 animate-bounce">
            <Info className="w-4 h-4" /> {addressWarning}
          </div>
        )}

        <div className="bg-white rounded-xl shadow-md p-4 mb-6 border border-orange-100">
          <div className="flex justify-between items-center mb-3">
            <span className="text-gray-500 text-xs font-bold uppercase tracking-wider">Delivery Zone</span>
            <span className="text-xs font-semibold text-orange-600 bg-orange-50 px-2 py-1 rounded">{zone === 'NYC' ? 'Price includes $1 surcharge' : 'Standard Jersey Price'}</span>
          </div>
          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button onClick={() => setZone('JC')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${zone === 'JC' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>Jersey City</button>
            <button onClick={() => setZone('NYC')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${zone === 'NYC' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>New York City</button>
          </div>
        </div>

        <div className="space-y-4 mb-8">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2"><Utensils className="w-5 h-5 text-orange-600" />Your Order</h2>
          {cart.map((tiffin, index) => (
            <div key={tiffin.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-100 flex justify-between items-center">
                <span className="font-bold text-gray-700 text-sm">Tiffin Set #{index + 1}</span>
                {cart.length > 1 && (<button onClick={() => removeTiffin(tiffin.id)} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 className="w-4 h-4" /></button>)}
              </div>
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div onClick={() => updateTiffin(tiffin.id, { type: 'Full Tiffin' })} className={`cursor-pointer border rounded-lg p-3 text-center transition ${tiffin.type === 'Full Tiffin' ? 'border-orange-500 bg-orange-50 ring-1 ring-orange-500' : 'border-gray-200 hover:border-orange-200'}`}>
                    <div className="font-bold text-gray-800">Full Tiffin</div>
                    <div className="text-xs text-gray-500 mt-1">2 Sabzis + Sides</div>
                    <div className="text-orange-600 font-bold mt-1">${getPrice('Full Tiffin')}</div>
                  </div>
                  <div onClick={() => updateTiffin(tiffin.id, { type: 'One Sabzi' })} className={`cursor-pointer border rounded-lg p-3 text-center transition ${tiffin.type === 'One Sabzi' ? 'border-orange-500 bg-orange-50 ring-1 ring-orange-500' : 'border-gray-200 hover:border-orange-200'}`}>
                    <div className="font-bold text-gray-800">One Sabzi</div>
                    <div className="text-xs text-gray-500 mt-1">1 Sabzi + Sides</div>
                    <div className="text-orange-600 font-bold mt-1">${getPrice('One Sabzi')}</div>
                  </div>
                </div>
                {tiffin.type === 'One Sabzi' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Select Vegetable</label>
                    <select value={tiffin.selectedVeg || ''} onChange={(e) => updateTiffin(tiffin.id, { selectedVeg: e.target.value })} className="w-full p-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 focus:outline-none">
                      <option value="" disabled>-- Choose Sabzi --</option>
                      {menu.vegOptions.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                )}
                <div>
                   <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Dietary Preference</label>
                   <div className="flex gap-2">
                     {['Regular', 'Jain', 'Swaminarayan'].map((d) => (
                       <button key={d} onClick={() => updateTiffin(tiffin.id, { diet: d as Diet })} className={`flex-1 py-1.5 text-xs font-medium rounded border ${tiffin.diet === d ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600 border-gray-200'}`}>{d}</button>
                     ))}
                   </div>
                </div>
                
                <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-100">
                  <span className="text-sm font-semibold text-gray-700">Quantity</span>
                  <div className="flex items-center gap-4">
                    <button onClick={() => decrementCount(tiffin.id)} className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-gray-100"><Minus className="w-4 h-4" /></button>
                    <span className="font-bold text-lg w-4 text-center">{tiffin.count}</span>
                    <button onClick={() => incrementCount(tiffin.id)} className="w-8 h-8 rounded-full bg-gray-900 text-white flex items-center justify-center hover:bg-gray-800"><Plus className="w-4 h-4" /></button>
                  </div>
                </div>

                <input type="text" placeholder="Custom notes (e.g. No Rice, Extra Roti)..." value={tiffin.customization || ''} onChange={(e) => updateTiffin(tiffin.id, { customization: e.target.value })} className="w-full text-sm border-b border-gray-200 py-2 focus:outline-none focus:border-orange-500 bg-transparent" />
              </div>
            </div>
          ))}
          <button onClick={addTiffin} className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 font-semibold flex items-center justify-center gap-2 hover:bg-gray-50 hover:border-gray-400 transition"><Plus className="w-5 h-5" />Add Different Tiffin Type</button>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-8">
           <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide">Delivery Info</h3>
            {savedDetails && <span className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">Auto-filled</span>}
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Contact</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Full Name" className="w-full p-3 bg-gray-50 rounded-lg text-sm border border-gray-200 focus:ring-1 focus:ring-orange-500 outline-none mb-3" />
              <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone Number" type="tel" className="w-full p-3 bg-gray-50 rounded-lg text-sm border border-gray-200 focus:ring-1 focus:ring-orange-500 outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Address Details</label>
              <div className="space-y-3">
                <div className="relative">
                  <Home className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <input 
                    value={street} 
                    onChange={e => setStreet(e.target.value)} 
                    placeholder="Street Address (e.g. 165 Liberty Ave)" 
                    className="w-full pl-10 p-3 bg-gray-50 rounded-lg text-sm border border-gray-200 focus:ring-1 focus:ring-orange-500 outline-none" 
                  />
                </div>
                <div className="flex gap-3">
                  <input 
                    value={apt} 
                    onChange={e => setApt(e.target.value)} 
                    placeholder="Apt/Floor (Optional)" 
                    className="w-1/2 p-3 bg-gray-50 rounded-lg text-sm border border-gray-200 focus:ring-1 focus:ring-orange-500 outline-none" 
                  />
                  <input 
                    value={zip} 
                    onChange={e => handleZipChange(e.target.value)} 
                    placeholder="Zip Code" 
                    className="w-1/2 p-3 bg-gray-50 rounded-lg text-sm border border-gray-200 focus:ring-1 focus:ring-orange-500 outline-none" 
                    maxLength={5}
                  />
                </div>
              </div>
            </div>

            {(zone === 'JC' && (zip.startsWith('10') || zip.startsWith('11'))) && (
               <div className="text-xs text-orange-600 flex items-center gap-1 bg-orange-50 p-2 rounded"><AlertTriangle className="w-3 h-3" /> Note: Zip code indicates NYC. Pricing updated.</div>
            )}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 w-full bg-white border-t border-gray-200 p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-50">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
             <div className="text-xs text-gray-500 font-medium">{cart.reduce((a, b) => a + b.count, 0)} Items</div>
             <div className="text-2xl font-bold text-gray-900">${calculateTotal()}</div>
          </div>
          <button onClick={handleOrder} disabled={loading} className={`flex items-center gap-2 bg-gray-900 text-white px-8 py-3 rounded-xl font-bold shadow-lg transform transition active:scale-95 ${loading ? 'opacity-70' : ''}`}>
            {loading ? 'Sending...' : 'Place Order'} <ShoppingBag className="w-5 h-5" />
          </button>
        </div>
      </div>
      <button onClick={onAdminRequest} className="fixed bottom-24 right-4 bg-gray-100 p-2 rounded-full opacity-30 hover:opacity-100 transition"><Settings className="w-4 h-4" /></button>
    </div>
  );
}

function AdminView({ onBack, user }: { onBack: () => void, user: FirebaseUser }) {
  const [pin, setPin] = useState('');
  const [auth, setAuth] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<'orders' | 'menu' | 'payments'>('orders');
  
  const [editMenu, setEditMenu] = useState<MenuData>({
    fixedItems: '', vegOptions: [], priceOneSabzi: 0, priceFullTiffin: 0, imageUrl: '', date: ''
  });
  const [vegsInput, setVegsInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    if (!auth || !user || !db) return;
    const menuRef = doc(db, 'artifacts', appId, 'public', 'data', 'daily_menu', 'today');
    getDoc(menuRef).then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as MenuData;
        setEditMenu(data);
        setVegsInput(data.vegOptions.join(', '));
      }
    });

    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'orders'), orderBy('timestamp', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(d => {
        const docData = d.data();
        const dateString = docData.dateString || (docData.timestamp?.toDate ? docData.timestamp.toDate().toLocaleDateString() : 'Unknown');
        return { id: d.id, ...docData, dateString } as Order;
      });
      setOrders(data);
    });
    return () => unsub();
  }, [auth, user]);

  const handleUpdateMenu = async () => {
    const vegArray = vegsInput.split(',').map(s => s.trim()).filter(s => s.length > 0);
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'daily_menu', 'today'), {
        ...editMenu,
        vegOptions: vegArray
      });
      alert("Menu Updated!");
    } catch (e) {
      alert("Error updating menu: " + e);
    }
  };

  const markDelivered = async (order: Order, method: 'whatsapp' | 'sms') => {
    if (!confirm(`Mark ${order.customerName} as delivered?`)) return;

    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'orders', order.id), {
      status: 'delivered'
    });

    const msg = `Hi ${order.customerName}, your tiffin has been delivered! 🍱\n\nPlease check your door.\nEnjoy your meal!`;
    const phone = order.phone.replace(/[^0-9]/g, '');

    if (method === 'whatsapp') {
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank');
    } else if (method === 'sms') {
      const url = `sms:${phone}?body=${encodeURIComponent(msg)}`;
      window.open(url, '_top'); 
    }
  };

  const markUserSettled = async (phone: string) => {
    if(confirm("Confirm payment received from this user? This will mark ALL their pending bills as paid.")) {
      const userOrders = orders.filter(o => o.phone === phone && o.paymentStatus !== 'paid');
      const batch = writeBatch(db);
      userOrders.forEach(o => {
        const ref = doc(db, 'artifacts', appId, 'public', 'data', 'orders', o.id);
        batch.update(ref, { paymentStatus: 'paid' });
      });
      await batch.commit();
      alert("Marked as paid!");
    }
  }

  const unpaidUsers = useMemo(() => {
    const map: Record<string, { name: string, phone: string, total: number, count: number }> = {};
    orders.forEach(o => {
      if (o.paymentStatus !== 'paid') {
        if (!map[o.phone]) map[o.phone] = { name: o.customerName, phone: o.phone, total: 0, count: 0 };
        map[o.phone].total += o.total;
        map[o.phone].count += 1;
      }
    });
    return Object.values(map);
  }, [orders]);

  const getRouteBatches = (zone: Zone) => {
    const zoneOrders = orders.filter(o => o.zone === zone && o.status !== 'delivered');
    zoneOrders.sort((a, b) => a.address.localeCompare(b.address));
    const batches = [];
    for (let i = 0; i < zoneOrders.length; i += 9) {
      batches.push(zoneOrders.slice(i, i + 9));
    }
    return batches;
  };

  const openBatchRoute = (batch: Order[]) => {
    if (batch.length === 0) return;
    const addresses = batch.map(o => encodeURIComponent(o.address));
    const destination = addresses.pop(); 
    const waypoints = addresses.join('|');
    const url = `https://www.google.com/maps/dir/?api=1&origin=My+Location&destination=${destination}&waypoints=${waypoints}&travelmode=driving`;
    window.open(url, '_blank');
  };

  const downloadCSV = () => {
    let csv = 'Date,Customer Name,Phone,Address,Zone,Order Details,Total,Status,Payment\n';
    orders.forEach(o => {
      // SAFEGUARDS ADDED HERE
      const address = o.address || '';
      const safeAddr = `"${address.replace(/"/g, '""')}"`;
      const tiffins = o.tiffins || [];
      const details = `"${tiffins.map(t => `${t.count}x ${t.type} (${t.diet})`).join('; ')}"`;
      csv += `${o.dateString},${o.customerName},${o.phone},${safeAddr},${o.zone},${details},${o.total},${o.status},${o.paymentStatus}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', 'tiffin_orders_report.csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const todayStr = new Date().toLocaleDateString();
  const displayOrders = showHistory 
    ? orders 
    : orders.filter(o => o.status !== 'delivered' || o.dateString === todayStr);

  if (!auth) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6">
        <h2 className="text-xl font-bold mb-4">Admin Login</h2>
        <input type="password" placeholder="PIN (1234)" className="p-3 border rounded mb-4" value={pin} onChange={e => setPin(e.target.value)} />
        <button onClick={() => pin === '1234' ? setAuth(true) : alert('Wrong')} className="bg-orange-600 text-white px-6 py-2 rounded">Login</button>
        <button onClick={onBack} className="mt-4 text-gray-500 text-sm">Cancel</button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 pb-20">
      <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-6 gap-4">
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <div className="flex bg-gray-100 p-1 rounded-lg self-start">
          <button onClick={() => setActiveTab('orders')} className={`px-4 py-2 text-sm rounded-md transition ${activeTab === 'orders' ? 'bg-white shadow text-gray-900 font-bold' : 'text-gray-500'}`}>Orders</button>
          <button onClick={() => setActiveTab('menu')} className={`px-4 py-2 text-sm rounded-md transition ${activeTab === 'menu' ? 'bg-white shadow text-gray-900 font-bold' : 'text-gray-500'}`}>Menu</button>
          <button onClick={() => setActiveTab('payments')} className={`px-4 py-2 text-sm rounded-md transition ${activeTab === 'payments' ? 'bg-white shadow text-gray-900 font-bold' : 'text-gray-500'}`}>Payments</button>
        </div>
        <div className="flex gap-2">
          <button onClick={downloadCSV} className="flex items-center gap-2 bg-green-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-green-700"><Download className="w-4 h-4" /> Excel</button>
          <button onClick={onBack} className="text-sm bg-gray-200 px-3 py-1 rounded">Exit</button>
        </div>
      </div>

      {activeTab === 'orders' && (
        <div className="space-y-6">
          <div className="bg-gray-900 text-white p-5 rounded-xl shadow-lg">
            <h2 className="font-bold text-orange-400 mb-4 flex items-center gap-2"><Navigation className="w-5 h-5" /> Driver Logistics</h2>
            <div className="grid md:grid-cols-2 gap-6">
               <div className="bg-gray-800 p-4 rounded-lg">
                 <h3 className="font-bold mb-3 text-sm text-gray-300 uppercase flex justify-between">Jersey City <span className="text-orange-400">{orders.filter(o => o.zone === 'JC' && o.status !== 'delivered').length} Stops</span></h3>
                 <div className="space-y-2">
                   {getRouteBatches('JC').map((batch, i) => (
                     <button key={i} onClick={() => openBatchRoute(batch)} className="w-full flex items-center justify-between bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded text-sm font-medium">
                       <span className="flex items-center gap-2"><Map className="w-4 h-4" /> Route {i+1}</span>
                       <span className="bg-blue-800 text-xs px-2 py-1 rounded">{batch.length} stops</span>
                     </button>
                   ))}
                   {getRouteBatches('JC').length === 0 && <p className="text-xs text-gray-500 italic">No pending deliveries.</p>}
                 </div>
               </div>
               <div className="bg-gray-800 p-4 rounded-lg">
                 <h3 className="font-bold mb-3 text-sm text-gray-300 uppercase flex justify-between">NYC <span className="text-orange-400">{orders.filter(o => o.zone === 'NYC' && o.status !== 'delivered').length} Stops</span></h3>
                 <div className="space-y-2">
                   {getRouteBatches('NYC').map((batch, i) => (
                     <button key={i} onClick={() => openBatchRoute(batch)} className="w-full flex items-center justify-between bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded text-sm font-medium">
                       <span className="flex items-center gap-2"><Map className="w-4 h-4" /> Route {i+1}</span>
                       <span className="bg-blue-800 text-xs px-2 py-1 rounded">{batch.length} stops</span>
                     </button>
                   ))}
                   {getRouteBatches('NYC').length === 0 && <p className="text-xs text-gray-500 italic">No pending deliveries.</p>}
                 </div>
               </div>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-orange-600 flex items-center gap-2"><Truck className="w-5 h-5" /> Orders ({displayOrders.length})</h2>
              <button onClick={() => setShowHistory(!showHistory)} className={`text-xs px-3 py-1 rounded ${showHistory ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'}`}>
                {showHistory ? 'History View' : 'Live View'}
              </button>
            </div>
            
            <div className="grid md:grid-cols-2 gap-4">
              {displayOrders.map((order) => (
                <div key={order.id} className={`p-4 rounded-xl shadow-sm border ${order.status === 'delivered' ? 'bg-gray-50 border-gray-200 opacity-70' : 'bg-white border-gray-200'}`}>
                  <div className="flex justify-between items-start mb-2">
                     <div>
                       <div className="font-bold flex items-center gap-2">
                         {order.customerName}
                         {order.status === 'delivered' && <span className="bg-green-100 text-green-800 text-[10px] px-1.5 py-0.5 rounded uppercase">Done</span>}
                       </div>
                       <div className="text-xs text-gray-500">{order.address}</div>
                       <div className="text-[10px] text-gray-400 mt-1">{order.dateString}</div>
                     </div>
                     <div className={`text-xs font-bold px-2 py-1 rounded ${order.zone === 'NYC' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>{order.zone}</div>
                  </div>
                  <div className="border-t border-gray-100 my-2 pt-2 space-y-2">
                    {(order.tiffins || []).map((item, idx) => (
                      <div key={idx} className="text-sm bg-gray-50 p-2 rounded">
                        <div className="flex justify-between font-semibold"><span>{item.count}x {item.type} ({item.diet})</span><span>${item.price * item.count}</span></div>
                        {item.type === 'One Sabzi' && <div className="text-xs text-orange-600">Veg: {item.selectedVeg}</div>}
                        {item.customization && <div className="text-xs italic text-gray-500">Note: {item.customization}</div>}
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between items-center mt-3 pt-2 border-t border-gray-100">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-lg">${order.total}</span>
                      {order.paymentStatus === 'paid' ? <span className="text-[10px] bg-green-100 text-green-800 px-1.5 py-0.5 rounded">PAID</span> : <span className="text-[10px] bg-red-100 text-red-800 px-1.5 py-0.5 rounded">UNPAID</span>}
                    </div>
                    <div className="flex gap-2">
                      {order.status !== 'delivered' && (
                        <>
                          <button 
                            onClick={() => markDelivered(order, 'sms')} 
                            className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition"
                            title="Deliver & Send SMS"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => markDelivered(order, 'whatsapp')} 
                            className="flex items-center gap-1 px-3 py-2 bg-green-600 text-white text-xs rounded-lg font-bold hover:bg-green-700 transition shadow-sm"
                            title="Deliver & Send WhatsApp"
                          >
                            <MessageCircle className="w-4 h-4" /> Deliver
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {displayOrders.length === 0 && <div className="col-span-full text-center text-gray-400 py-10">No active orders found.</div>}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div>
          <h2 className="font-bold text-orange-600 mb-4 flex items-center gap-2"><DollarSign className="w-5 h-5" /> Outstanding Balances</h2>
          <div className="bg-white rounded-xl shadow border border-gray-200 overflow-hidden">
            {unpaidUsers.length > 0 ? (
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-500 font-semibold border-b">
                  <tr>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Unpaid Orders</th>
                    <th className="p-4">Total Due</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {unpaidUsers.map((u, i) => (
                    <tr key={i} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="p-4">
                        <div className="font-bold">{u.name}</div>
                        <div className="text-gray-400 text-xs">{u.phone}</div>
                      </td>
                      <td className="p-4 text-gray-600">{u.count} orders pending</td>
                      <td className="p-4 text-red-600 font-bold text-lg">${u.total}</td>
                      <td className="p-4 text-right">
                        <button 
                          onClick={() => markUserSettled(u.phone)}
                          className="bg-green-600 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-green-700 shadow-sm"
                        >
                          Mark Settled
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-10 text-center text-gray-400">All customers are paid up! 🎉</div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'menu' && (
        <div className="bg-white p-5 rounded-xl shadow border border-gray-200 max-w-lg mx-auto">
          <h2 className="font-bold text-orange-600 mb-4 flex items-center gap-2"><ChefHat className="w-5 h-5" /> Update Menu</h2>
          <div className="space-y-3">
             <div><label className="text-xs font-bold text-gray-500">Date Title</label><input className="w-full p-2 border rounded" value={editMenu.date} onChange={e => setEditMenu({...editMenu, date: e.target.value})} /></div>
             <div><label className="text-xs font-bold text-gray-500">Fixed Items (Shared)</label><input className="w-full p-2 border rounded" placeholder="Rice, Dal..." value={editMenu.fixedItems} onChange={e => setEditMenu({...editMenu, fixedItems: e.target.value})} /></div>
             <div><label className="text-xs font-bold text-gray-500">Vegetables</label><textarea className="w-full p-2 border rounded" placeholder="Paneer, Chole..." value={vegsInput} onChange={e => setVegsInput(e.target.value)} rows={2} /></div>
             <div className="flex gap-2">
               <div className="w-1/2"><label className="text-xs font-bold text-gray-500">1 Sabzi $</label><input type="number" className="w-full p-2 border rounded" value={editMenu.priceOneSabzi} onChange={e => setEditMenu({...editMenu, priceOneSabzi: parseInt(e.target.value)})} /></div>
               <div className="w-1/2"><label className="text-xs font-bold text-gray-500">Full Tiffin $</label><input type="number" className="w-full p-2 border rounded" value={editMenu.priceFullTiffin} onChange={e => setEditMenu({...editMenu, priceFullTiffin: parseInt(e.target.value)})} /></div>
             </div>
             <div><label className="text-xs font-bold text-gray-500">Image URL</label><input className="w-full p-2 border rounded" value={editMenu.imageUrl} onChange={e => setEditMenu({...editMenu, imageUrl: e.target.value})} /></div>
             <button onClick={handleUpdateMenu} className="w-full bg-gray-900 text-white py-3 rounded-lg font-bold">Save Menu</button>
          </div>
        </div>
      )}
    </div>
  );
}