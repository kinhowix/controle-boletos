import Sidebar from "./Sidebar";
import Header from "./Header";

export default function MainLayout({ children }) {
  return (
    <div className="flex min-h-screen w-full bg-gray-900 text-gray-100">
      <Sidebar />

      <div className="flex-1 min-w-0 bg-gray-950 overflow-x-clip">
        <Header />

        <div className="p-3 sm:p-5 lg:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}