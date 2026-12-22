import { Suspense, lazy } from "react";
import { Button } from "@chakra-ui/react";
import { Link, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { EmptyState, Loading, Page } from "./components/ui";
import { IS_DEPLOYED } from "./config";
import Landing from "./pages/Landing";

const Events = lazy(() => import("./pages/Events"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const Resale = lazy(() => import("./pages/Resale"));
const Ticket = lazy(() => import("./pages/Ticket"));
const Collection = lazy(() => import("./pages/Collection"));
const MyTickets = lazy(() => import("./pages/MyTickets"));
const Organizer = lazy(() => import("./pages/Organizer"));
const RequestEvent = lazy(() => import("./pages/RequestEvent"));
const OrganizerEvent = lazy(() => import("./pages/OrganizerEvent"));
const Admin = lazy(() => import("./pages/Admin"));
const AdminEvent = lazy(() => import("./pages/AdminEvent"));
const Gate = lazy(() => import("./pages/Gate"));

const NotDeployed = () => (
  <Page title="Not available yet">
    <EmptyState title="Contracts are not deployed">This page needs the ChainPass contracts on this network.</EmptyState>
  </Page>
);

const NotFound = () => (
  <Page title="Page not found">
    <EmptyState title="There is nothing here" action={<Button as={Link} to="/events">Browse events</Button>}>
      The link may be wrong or out of date.
    </EmptyState>
  </Page>
);

const live = (element) => (IS_DEPLOYED ? element : <NotDeployed />);

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<Loading label="Loading page" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/events" element={live(<Events />)} />
          <Route path="/events/:id" element={live(<EventDetail />)} />
          <Route path="/resale" element={live(<Resale />)} />
          <Route path="/tickets" element={live(<MyTickets />)} />
          <Route path="/tickets/:id" element={live(<Ticket />)} />
          <Route path="/collection" element={live(<Collection />)} />
          <Route path="/organizer" element={live(<Organizer />)} />
          <Route path="/organizer/new" element={live(<RequestEvent />)} />
          <Route path="/organizer/events/:id" element={live(<OrganizerEvent />)} />
          <Route path="/gate" element={live(<Gate />)} />
          <Route path="/admin" element={live(<Admin />)} />
          <Route path="/admin/events/:id" element={live(<AdminEvent />)} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
