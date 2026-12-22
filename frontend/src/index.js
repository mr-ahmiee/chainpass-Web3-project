import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ChakraProvider } from "@chakra-ui/react";
import "@fontsource-variable/manrope";
import App from "./App";
import { ChainPassProvider } from "./context/ChainPass";
import theme from "./theme";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ChakraProvider theme={theme} toastOptions={{ defaultOptions: { position: "bottom-right" } }}>
      <BrowserRouter>
        <ChainPassProvider>
          <App />
        </ChainPassProvider>
      </BrowserRouter>
    </ChakraProvider>
  </React.StrictMode>
);
