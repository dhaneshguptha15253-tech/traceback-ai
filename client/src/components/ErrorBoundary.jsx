import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected interface error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '60vh',
            display: 'grid',
            placeItems: 'center',
            padding: '32px',
          }}
        >
          <div className="surface-band" style={{ maxWidth: 480, textAlign: 'center' }}>
            <AlertTriangle size={28} color="#B63D45" style={{ margin: '0 auto 12px' }} />
            <h2 style={{ fontSize: 20, marginBottom: 8 }}>Something interrupted this view</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 18 }}>
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                if (this.props.onReset) this.props.onReset();
              }}
            >
              <RotateCcw size={16} />
              Return to Overview
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
