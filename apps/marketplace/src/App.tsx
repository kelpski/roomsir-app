import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CustomerLayout, ErrorBoundary, PageFallback, ScrollToTop } from './components/Layout';
import Home from './pages/Home';

const Search = lazy(() => import('./pages/Search'));
const Product = lazy(() => import('./pages/Product'));
const VendorStore = lazy(() => import('./pages/VendorStore'));
const Favorites = lazy(() => import('./pages/Favorites'));
const CartPage = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const CheckoutComplete = lazy(() => import('./pages/CheckoutComplete'));
const TestPayment = lazy(() => import('./pages/TestPayment'));
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation'));
const Rentals = lazy(() => import('./pages/Rentals'));
const RentalDetail = lazy(() => import('./pages/RentalDetail'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Account = lazy(() => import('./pages/account/Account'));
const Legal = lazy(() => import('./pages/Legal'));
const Support = lazy(() => import('./pages/Support'));
const SignIn = lazy(() => import('./pages/auth/SignIn'));
const SignUp = lazy(() => import('./pages/auth/SignUp'));
const Forgot = lazy(() => import('./pages/auth/Forgot'));
const Reset = lazy(() => import('./pages/auth/Reset'));
const Verify = lazy(() => import('./pages/auth/Verify'));
const NotFound = lazy(() => import('./pages/NotFound'));
const VendorApp = lazy(() => import('./pages/vendor/VendorApp'));

export function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route
          path="/vendor/*"
          element={
            <ErrorBoundary>
              <Suspense fallback={<PageFallback />}>
                <VendorApp />
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route element={<CustomerLayout />}>
          <Route index element={<Home />} />
          <Route path="search" element={<Search />} />
          <Route path="c/:category" element={<Search />} />
          <Route path="p/:slug" element={<Product />} />
          <Route path="v/:slug" element={<VendorStore />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="checkout/complete" element={<CheckoutComplete />} />
          <Route path="checkout/test-payment/extension/:extensionId" element={<TestPayment />} />
          <Route path="checkout/test-payment/:orderId" element={<TestPayment />} />
          <Route path="orders/:id" element={<OrderConfirmation />} />
          <Route path="rentals" element={<Rentals />} />
          <Route path="rentals/:id" element={<RentalDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="account/*" element={<Account />} />
          <Route path="legal" element={<Navigate to="/legal/terms" replace />} />
          <Route path="legal/:slug" element={<Legal />} />
          <Route path="support" element={<Support />} />
          <Route path="sign-in" element={<SignIn />} />
          <Route path="auth/sign-in" element={<SignIn />} />
          <Route path="sign-up" element={<SignUp />} />
          <Route path="forgot-password" element={<Forgot />} />
          <Route path="auth/reset" element={<Reset />} />
          <Route path="auth/verify" element={<Verify />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
