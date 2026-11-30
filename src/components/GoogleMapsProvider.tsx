import React from "react";

interface GoogleMapsProviderProps {
  children: React.ReactNode;
}

const GoogleMapsProvider: React.FC<GoogleMapsProviderProps> = ({ children }) => {
  return <>{children}</>;
};

export default GoogleMapsProvider;
