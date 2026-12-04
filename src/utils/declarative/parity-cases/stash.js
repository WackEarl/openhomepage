const stats = {
  scene_count: 120,
  scenes_size: 123456789012,
  scenes_duration: 360000,
  image_count: 45,
  images_size: 1234567,
  gallery_count: 6,
  performer_count: 7,
  studio_count: 8,
  movie_count: 9,
  tag_count: 10,
  total_o_count: 11,
  total_play_duration: 12345,
  total_play_count: 13,
  scenes_played: 14,
};

const parityCase = {
  type: "stash",
  widget: { url: "http://stash.example", key: "st-key" },
  upstream: ({ method, path, query }) =>
    method === "POST" && path === "/graphql" && query.apikey === "st-key" ? { data: { stats } } : undefined,
};

export default parityCase;
