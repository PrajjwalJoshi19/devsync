import { Link, Navigate } from 'react-router-dom';
import { Zap, Layers, Shield, Activity, ArrowRight, Code, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const LandingPage = () => {
  const { user } = useAuth();

  // If user is already logged in, redirect them to dashboard
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-bg-page text-text-primary font-sans overflow-x-hidden selection:bg-brand selection:text-white">
      {/* Navigation */}
      <nav className="fixed w-full z-50 top-0 transition-all duration-300 border-b border-border-default bg-bg-surface/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand flex items-center justify-center shadow-lg shadow-brand/20">
              <Zap size={18} className="text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">DevSync</span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              to="/login"
              className="text-sm font-medium text-text-secondary hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm font-medium bg-brand hover:bg-brand-hover text-white px-4 py-2 rounded-lg transition-all shadow-md hover:shadow-brand/25 active:scale-95"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 px-6">
        {/* Background glow effects */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-brand/20 rounded-full blur-[120px] pointer-events-none -z-10"></div>
        <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-accent/10 rounded-full blur-[100px] pointer-events-none -z-10"></div>
        
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand/10 border border-brand/20 text-brand text-sm font-medium mb-8 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-brand"></span>
            Real-time Engineering Collaboration
          </div>
          
          <h1 className="text-5xl lg:text-7xl font-extrabold tracking-tight text-white mb-6 leading-tight">
            Ship code faster with <br className="hidden lg:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand via-accent to-brand bg-300% animate-gradient">
              perfect synchronization
            </span>
          </h1>
          
          <p className="text-lg lg:text-xl text-text-secondary mb-10 max-w-2xl mx-auto leading-relaxed">
            The multi-tenant agile project management platform built for modern development teams. Experience zero-latency task tracking with enterprise-grade security.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/register"
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-brand hover:bg-brand-hover text-white px-8 py-3.5 rounded-xl text-lg font-medium transition-all shadow-lg hover:shadow-brand/30 active:scale-95 group"
            >
              Start Building Free
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <a
              href="https://github.com/PrajjwalJoshi19/devsync"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-bg-card hover:bg-bg-hover text-white border border-border-default hover:border-border-subtle px-8 py-3.5 rounded-xl text-lg font-medium transition-all active:scale-95"
            >
              <Code size={20} />
              View Source
            </a>
          </div>
        </div>
      </section>

      {/* Features Dashboard Preview (Mockup) */}
      <section className="max-w-6xl mx-auto px-6 pb-24 -mt-8">
        <div className="rounded-2xl border border-border-default bg-bg-surface shadow-2xl shadow-black/50 overflow-hidden relative group">
          {/* Mockup Header */}
          <div className="h-12 border-b border-border-default flex items-center px-4 gap-2 bg-[#10141a]">
            <div className="w-3 h-3 rounded-full bg-error/80"></div>
            <div className="w-3 h-3 rounded-full bg-warning/80"></div>
            <div className="w-3 h-3 rounded-full bg-success/80"></div>
            <div className="mx-auto bg-bg-page px-4 py-1 rounded text-xs text-text-muted font-mono flex items-center gap-2">
              <Zap size={10} className="text-brand"/> devsync.app
            </div>
          </div>
          {/* Mockup Body */}
          <div className="p-8 grid md:grid-cols-3 gap-6 bg-gradient-to-b from-bg-surface to-bg-page/50">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-bg-card rounded-xl p-5 border border-border-default/50 shadow-sm transition-transform duration-500 hover:-translate-y-1 cursor-default">
                <div className="flex items-center gap-3 mb-4">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${i === 1 ? 'bg-error/20 text-error' : i === 2 ? 'bg-warning/20 text-warning' : 'bg-success/20 text-success'}`}>
                    <Activity size={16} />
                  </div>
                  <div className="h-4 w-24 bg-border-default/50 rounded animate-pulse"></div>
                </div>
                <div className="space-y-3">
                  <div className="h-2 w-full bg-border-default/30 rounded"></div>
                  <div className="h-2 w-4/5 bg-border-default/30 rounded"></div>
                  <div className="h-2 w-5/6 bg-border-default/30 rounded"></div>
                </div>
              </div>
            ))}
          </div>
          
          {/* Overlay to encourage signup */}
          <div className="absolute inset-0 bg-bg-page/40 backdrop-blur-[2px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
             <Link to="/register" className="bg-white text-bg-page px-6 py-2 rounded-full font-bold shadow-xl flex items-center gap-2 transform translate-y-4 group-hover:translate-y-0 transition-all duration-300">
               Enter Workspace <ArrowRight size={16} />
             </Link>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="bg-bg-surface border-y border-border-default py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">Engineering at the speed of thought</h2>
            <p className="text-text-secondary max-w-2xl mx-auto text-lg">Stop waiting for pages to refresh. Start focusing on what matters.</p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard 
              icon={<LayoutDashboard size={24} className="text-brand" />}
              title="Agile Kanban Boards"
              description="Manage tasks visually with flexible boards. Move items from Todo to Done with seamless drag-and-drop mechanics."
            />
            <FeatureCard 
              icon={<Activity size={24} className="text-accent" />}
              title="Real-Time Sync"
              description="Powered by WebSockets. Any task updated on your screen instantly snaps into place on your teammate's screen. Zero latency."
            />
            <FeatureCard 
              icon={<Layers size={24} className="text-warning" />}
              title="Multi-Tenant Org"
              description="Create isolated workspaces. A robust schema built for enterprise scale allowing infinite nested projects within organizations."
            />
            <FeatureCard 
              icon={<Shield size={24} className="text-success" />}
              title="Strict RBAC Security"
              description="Owner, Admin, and Member roles strictly enforced at the middleware layer. Your data is isolated and completely secure."
            />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-brand/10 rounded-full blur-[100px] pointer-events-none -z-10"></div>
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-4xl font-bold text-white mb-6">Ready to sync your workflow?</h2>
          <p className="text-xl text-text-secondary mb-10">Join developers who are managing complex engineering projects with DevSync.</p>
          <Link
            to="/register"
            className="inline-flex items-center justify-center gap-2 bg-white text-bg-page hover:bg-gray-200 px-8 py-4 rounded-xl text-lg font-bold transition-all shadow-xl active:scale-95"
          >
            Create Your Free Workspace
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-default bg-bg-surface py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 opacity-80">
            <Zap size={16} className="text-brand" />
            <span className="text-lg font-bold text-white">DevSync</span>
          </div>
          <p className="text-text-muted text-sm text-center md:text-left">
            © {new Date().getFullYear()} DevSync. Built for modern engineering teams. 
            <span className="hidden md:inline"> | </span>
            <br className="md:hidden" />
            Developed by Prajjwal Joshi
          </p>
        </div>
      </footer>
    </div>
  );
};

const FeatureCard = ({ icon, title, description }) => (
  <div className="bg-bg-page border border-border-default rounded-2xl p-8 hover:border-brand/50 transition-colors group">
    <div className="w-12 h-12 bg-bg-surface rounded-xl flex items-center justify-center border border-border-default mb-6 group-hover:scale-110 group-hover:bg-brand/10 transition-all">
      {icon}
    </div>
    <h3 className="text-xl font-bold text-white mb-3">{title}</h3>
    <p className="text-text-secondary leading-relaxed">{description}</p>
  </div>
);

export default LandingPage;
