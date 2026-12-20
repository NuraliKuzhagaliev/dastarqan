// npx webpack -c demo/playground/webpack.config.js   writes demo/playground/dist, a static site
const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");

process.env.NODE_ENV = "production";
process.env.BABEL_ENV = "production";

module.exports = {
  mode: "production",
  entry: path.join(__dirname, "index.tsx"),
  output: {
    path: path.join(__dirname, "dist"),
    filename: "[name].[contenthash:8].js",
    publicPath: "auto",
    clean: true,
  },
  resolve: {
    extensions: [".tsx", ".ts", ".mjs", ".js", ".json"],
    fallback: { path: require.resolve("path-browserify") },
  },
  performance: { hints: false },
  module: {
    rules: [
      {
        oneOf: [
          {
            test: /\.(tsx?|jsx?|mjs)$/,
            exclude: /node_modules/,
            resolve: { fullySpecified: false },
            loader: "babel-loader",
            options: { babelrc: false, configFile: false, presets: [["react-app", { runtime: "automatic" }]] },
          },
          {
            test: /\.module\.css$/,
            use: [
              "style-loader",
              { loader: "css-loader", options: { modules: { localIdentName: "[name]__[local]" } } },
            ],
          },
          { test: /\.css$/, use: ["style-loader", "css-loader"] },
          { test: /\.(png|svg|jpe?g|gif|woff2?)$/, type: "asset/resource" },
        ],
      },
    ],
  },
  plugins: [new HtmlWebpackPlugin({ template: path.join(__dirname, "index.html") })],
};
